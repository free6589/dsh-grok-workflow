/**
 * Durable task board: the truth layer for two-level team management.
 *
 * Model (aligns with the dsh-agent-team shared task board):
 *
 * - The dispatcher (upper level) creates rows: id, title, and `blocked_by`
 *   dependency wiring. Workers (lower level) only move rows through the
 *   state machine. What is on disk decides who owns what — never memory.
 * - Task ids are globally unique per board; creating a duplicate id fails.
 * - Mutations accept an optional compare-and-swap guard on `version`: when the
 *   caller passes the version it read and the stored row has moved on, the
 *   change is refused with `TaskboardError('version-conflict')` carrying both
 *   versions. The guard is the caller's job. A mutation called without it is
 *   applied to the row as it is on disk at that moment, so the board cannot
 *   tell a stale read from a fresh one and does not claim to: an unguarded read
 *   → mutate sequence is last-writer-wins on this axis. The in-tree dispatcher
 *   session calls `claim`/`assign`/`requeue`/`blockTask` without a guard, so
 *   its writes take the stored row rather than failing a stale read. Pass the
 *   guard wherever a stale read must fail instead of being applied.
 * - The guard is checked against the file, not against a stale in-memory
 *   copy: each mutation takes the board's exclusive lock file, re-reads
 *   `store.jsonl`, checks the row against what is on disk, applies the
 *   change, and persists. Two workers that read the same version therefore
 *   cannot both win — the loser sees `version-conflict` — and concurrent
 *   claims on different rows cannot erase each other (a whole-file rewrite
 *   without the lock could). `get`/`list` still serve the last loaded
 *   snapshot; a read-only observer calls `reload()` to see other writers.
 * - State machine: `pending → in_progress → completed | failed | blocked`;
 *   `blocked → pending` requeues a task; `failed → pending` retries it;
 *   `completed` rows are immutable and reject every mutation.
 * - Dependencies: `blocked_by` lists predecessor ids. `claim` (and
 *   `requeue` back into `pending` when the task was `blocked`/`failed`)
 *   refuses while any predecessor is missing or not `completed`, with
 *   `TaskboardError('dependency-blocked')` naming the unmet ids.
 * - No cycles: `create` and `setDependencies` refuse wiring that would close
 *   a dependency loop (`TaskboardError('dependency-cycle')`) and leave the
 *   board untouched. A loop can never be claimed — every member waits on
 *   another member — so it is refused at the write instead of becoming a
 *   permanently stuck queue. A board that already holds one (written before
 *   this check existed, or by hand) still loads, and `setDependencies` on one
 *   of its members is how it is broken: only the new wiring is checked, so a
 *   member can drop the edge that closes the loop.
 * - Every row — id, title, status, owner, blocked_by, version, timestamps,
 *   detail — is persisted to `store.jsonl`. Reopening the same directory
 *   recovers all of it, so a restart loses nothing.
 *
 * Durability (same idea as `src/checkpoint/writer.ts`, taskboard-local):
 * the whole board (one JSON object per line, each carrying the schema tag
 * and a sha-256 checksum over its canonical payload) is serialized, written
 * to a hidden `*.tmp` file in the board directory with an fsync, and only
 * then renamed over `store.jsonl`. A reader therefore never sees a
 * half-written store, and a failed write leaves the previous store intact.
 * Lines whose checksum no longer matches are refused on open.
 *
 * Crash recovery, concretely: a process killed between the `*.tmp` write and
 * the rename leaves the previous `store.jsonl` authoritative and one hidden
 * temporary file behind, which no reader ever opens. A process killed while
 * holding the claim lock leaves the lock file behind; the next writer decides
 * what that file is from the identity stamped inside it, and removes it only
 * once the lock is older than `lockStaleMs` (default 5 s) and its owner is
 * provably gone. A store whose last line was torn by a non-atomic writer is
 * refused with `TaskboardError('integrity')` rather than silently dropped.
 *
 * Lock identity, concretely: the lock file holds `{pid, nonce, startedAt,
 * host}` — plus the kernel boot id and the process start tick on Linux — so a
 * PID that has since been reused by an unrelated process cannot hold the board
 * hostage. A reaper compares the recorded identity with the process that now
 * owns that number and reclaims the lock only when the two differ. A legacy
 * lock that carries a bare PID has no identity to compare (a live unrelated
 * process behind that number looks exactly like the real owner), so it is
 * reclaimed by age alone with an explicit warning; that is what keeps an old
 * bare-PID lock from blocking the board forever. Reclaiming and releasing both
 * re-read the record first and check the nonce and the inode, so a fresh lock
 * created in the window between inspection and removal is never deleted. A
 * release that cannot remove the file retries and then warns instead of
 * swallowing the failure.
 */

import { createHash, randomBytes } from 'node:crypto'
import { mkdir, open, readFile, rename, rm, stat } from 'node:fs/promises'
import type { FileHandle } from 'node:fs/promises'
import { hostname } from 'node:os'
import { basename, dirname, join } from 'node:path'
import {
  assertTaskRecord,
  TASKBOARD_LIMITS,
  TASKBOARD_LOCK,
  TASKBOARD_LOCK_FILE,
  TASKBOARD_SCHEMA,
  TASKBOARD_STORE_FILE,
  type CloseOptions,
  type CreateTaskInput,
  type TaskboardOptions,
  type TaskRecord,
} from './types.js'

export type { CloseOptions, CreateTaskInput, TaskRecord, TaskStatus, TaskboardOptions } from './types.js'
export { TASKBOARD_LIMITS, TASKBOARD_LOCK, TASKBOARD_LOCK_FILE, TASKBOARD_SCHEMA, TASKBOARD_STORE_FILE } from './types.js'
export { assertTaskRecord } from './types.js'

/** Machine-readable failure reasons; every method throws only these. */
export type TaskboardErrorCode =
  | 'duplicate-id'
  | 'not-found'
  | 'version-conflict'
  | 'invalid-transition'
  | 'immutable'
  | 'dependency-blocked'
  | 'dependency-cycle'
  | 'invalid-input'
  | 'too-large'
  | 'io'
  | 'integrity'

/** Error thrown by every `TaskBoard` failure, with a stable `code`. */
export class TaskboardError extends Error {
  readonly code: TaskboardErrorCode
  /** The version the caller passed as its CAS guard, when relevant. */
  readonly expectedVersion?: number | undefined
  /** The version actually stored, when relevant. */
  readonly actualVersion?: number | undefined
  /** Dependency ids that are missing or not completed, for `dependency-blocked`. */
  readonly unmet?: readonly string[] | undefined
  /** The loop as `X -> Y -> X`, for `dependency-cycle`. */
  readonly cycle?: readonly string[] | undefined

  constructor(
    code: TaskboardErrorCode,
    message: string,
    extra?: {
      expectedVersion?: number | undefined
      actualVersion?: number | undefined
      unmet?: readonly string[] | undefined
      cycle?: readonly string[] | undefined
    },
  ) {
    super(message)
    this.name = 'TaskboardError'
    this.code = code
    this.expectedVersion = extra?.expectedVersion
    this.actualVersion = extra?.actualVersion
    this.unmet = extra?.unmet
    this.cycle = extra?.cycle
  }
}

/** Returned alongside a snapshot so callers can distinguish stale reads. */
export interface TaskSnapshot {
  task: TaskRecord
}

interface StoredLine {
  schema: string
  checksum: string
  task: TaskRecord
}

/** Sort object keys so the checksum is reproducible offline. */
function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return 'null'
  if (typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entry]) => entry !== undefined)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
  return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`).join(',')}}`
}

function checksumOf(task: TaskRecord): string {
  return createHash('sha256').update(canonicalJson(task), 'utf8').digest('hex')
}

function checkId(id: string): void {
  if (id === '' || id.length > TASKBOARD_LIMITS.idChars) {
    throw new TaskboardError('invalid-input', `task id must be 1..${TASKBOARD_LIMITS.idChars} characters`)
  }
}

function checkTitle(title: string): void {
  if (title === '' || title.length > TASKBOARD_LIMITS.titleChars) {
    throw new TaskboardError('invalid-input', `task title must be 1..${TASKBOARD_LIMITS.titleChars} characters`)
  }
}

function checkOwner(owner: string): void {
  if (owner === '' || owner.length > TASKBOARD_LIMITS.ownerChars) {
    throw new TaskboardError('invalid-input', `task owner must be 1..${TASKBOARD_LIMITS.ownerChars} characters`)
  }
}

function checkDetail(detail: string): void {
  if (detail.length > TASKBOARD_LIMITS.detailChars) {
    throw new TaskboardError('invalid-input', `task detail must be at most ${TASKBOARD_LIMITS.detailChars} characters`)
  }
}

function checkBlockedBy(blockedBy: readonly string[]): string[] {
  if (blockedBy.length > TASKBOARD_LIMITS.blockedByItems) {
    throw new TaskboardError(
      'invalid-input',
      `task blocked_by must hold at most ${TASKBOARD_LIMITS.blockedByItems} ids`,
    )
  }
  const seen = new Set<string>()
  const out: string[] = []
  for (const entry of blockedBy) {
    checkId(entry)
    if (!seen.has(entry)) {
      seen.add(entry)
      out.push(entry)
    }
  }
  return out
}

function nowIso(): string {
  return new Date().toISOString()
}

function clone(task: TaskRecord): TaskRecord {
  return { ...task, blocked_by: [...task.blocked_by] }
}

function parseLine(line: string, lineNo: number): TaskRecord {
  let parsed: unknown
  try {
    parsed = JSON.parse(line)
  } catch {
    throw new TaskboardError('integrity', `store.jsonl line ${lineNo} is not valid JSON`)
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw new TaskboardError('integrity', `store.jsonl line ${lineNo} is not an object`)
  }
  const envelope = parsed as Record<string, unknown>
  if (envelope['schema'] !== TASKBOARD_SCHEMA) {
    throw new TaskboardError('integrity', `store.jsonl line ${lineNo} carries an unknown schema`)
  }
  if (typeof envelope['checksum'] !== 'string') {
    throw new TaskboardError('integrity', `store.jsonl line ${lineNo} carries no checksum`)
  }
  const task = assertTaskRecord(envelope['task'])
  if (checksumOf(task) !== envelope['checksum']) {
    throw new TaskboardError('integrity', `store.jsonl line ${lineNo} fails its checksum (task ${task.id})`)
  }
  return task
}

/**
 * One durable board: one directory, one `store.jsonl`, every mutation
 * persisted before it returns. Every mutation re-reads the store under the
 * board's exclusive lock, so two handles (in one process or several) can
 * never both win the same claim and cannot drop each other's rows.
 */
export class TaskBoard {
  private readonly dir: string
  private readonly file: string
  private readonly lockFile: string
  private readonly lockTimeoutMs: number
  private readonly lockStaleMs: number
  private readonly tasks = new Map<string, TaskRecord>()

  private constructor(dir: string, options: TaskboardOptions) {
    this.dir = dir
    this.file = join(dir, TASKBOARD_STORE_FILE)
    this.lockFile = join(dir, TASKBOARD_LOCK_FILE)
    this.lockTimeoutMs = checkLockMs('lockTimeoutMs', options.lockTimeoutMs, TASKBOARD_LOCK.defaultTimeoutMs)
    this.lockStaleMs = checkLockMs('lockStaleMs', options.lockStaleMs, TASKBOARD_LOCK.defaultStaleMs)
  }

  /** Open the board at `dir`, creating it (empty) when no store exists. */
  static async open(dir: string, options: TaskboardOptions = {}): Promise<TaskBoard> {
    const board = new TaskBoard(dir, options)
    await board.load()
    return board
  }

  /** Directory holding `store.jsonl`. */
  get directory(): string {
    return this.dir
  }

  /** Number of rows on the board. */
  get size(): number {
    return this.tasks.size
  }

  /**
   * Re-read `store.jsonl` so this handle's `get`/`list` see rows another
   * handle wrote. Mutations already re-read under the lock; this is for
   * read-only observers.
   */
  async reload(): Promise<void> {
    await this.load()
  }

  /** Read one row; throws `not-found` for an unknown id. The result is a copy. */
  get(id: string): TaskRecord {
    const task = this.tasks.get(id)
    if (task === undefined) throw new TaskboardError('not-found', `unknown task: ${id}`)
    return clone(task)
  }

  /** True when a row with this id exists; never throws. */
  has(id: string): boolean {
    return this.tasks.has(id)
  }

  /** List every row, sorted by id. Each entry is a copy. */
  list(): TaskRecord[] {
    return [...this.tasks.values()].sort((left, right) => (left.id < right.id ? -1 : 1)).map(clone)
  }

  /**
   * List every row in arrival order (`seq`, then id), each entry a copy.
   *
   * WHY a second order: `list()` is sorted by id for a deterministic read,
   * but a queue is ordered by arrival. `seq` is persisted on the row, so this
   * order is the same before and after a restart — which the file order is
   * not, because rows are written sorted by id.
   */
  arrival(): TaskRecord[] {
    return [...this.tasks.values()]
      .sort((left, right) => {
        const delta = (left.seq ?? Number.MAX_SAFE_INTEGER) - (right.seq ?? Number.MAX_SAFE_INTEGER)
        if (delta !== 0) return delta
        return left.id < right.id ? -1 : 1
      })
      .map(clone)
  }

  /**
   * Create one `pending`, unowned row. The id must be globally unique on
   * this board — across handles and restarts, because the duplicate check
   * runs against the store under the lock; a duplicate fails with
   * `duplicate-id` and changes nothing.
   */
  async create(input: CreateTaskInput): Promise<TaskRecord> {
    checkId(input.id)
    checkTitle(input.title)
    const blockedBy = checkBlockedBy(input.blocked_by ?? [])
    if (blockedBy.includes(input.id)) {
      throw new TaskboardError('invalid-input', `task ${input.id} cannot depend on itself`)
    }
    return this.withLock(async () => {
      await this.load()
      if (this.tasks.has(input.id)) {
        throw new TaskboardError('duplicate-id', `task id already exists: ${input.id}`)
      }
      if (this.tasks.size + 1 > TASKBOARD_LIMITS.maxTasks) {
        throw new TaskboardError('too-large', `board holds at most ${TASKBOARD_LIMITS.maxTasks} tasks`)
      }
      // WHY a new row can still close a loop: `blocked_by` may name an id that
      // does not exist yet, so an earlier row can be waiting on this very id —
      // creating it with a dependency back onto that row would close the loop.
      this.requireAcyclic(input.id, blockedBy)
      const stamped = nowIso()
      const task: TaskRecord = {
        id: input.id,
        title: input.title,
        status: 'pending',
        owner: null,
        blocked_by: blockedBy,
        version: 1,
        // Arrival number, taken from what is on disk under the lock, so two
        // creators (in this process or another) cannot draw the same one.
        seq: this.nextSeq(),
        createdAt: stamped,
        updatedAt: stamped,
        detail: null,
      }
      this.tasks.set(task.id, task)
      try {
        await this.persist()
      } catch (error) {
        this.tasks.delete(task.id)
        throw error
      }
      return clone(task)
    })
  }

  /**
   * Claim a `pending` row: assign `owner` and move it to `in_progress`.
   * Refuses while any `blocked_by` predecessor is missing or not
   * `completed` (`dependency-blocked`), and refuses a stale CAS guard
   * (`version-conflict`).
   */
  async claim(id: string, owner: string, expectedVersion?: number): Promise<TaskRecord> {
    checkOwner(owner)
    return this.mutate(id, expectedVersion, (task) => {
      if (task.status !== 'pending') {
        throw new TaskboardError(
          'invalid-transition',
          `task ${id} cannot be claimed from status ${task.status}`,
        )
      }
      this.requireDependencies(task)
      return { ...task, status: 'in_progress', owner }
    })
  }

  /** Mark an `in_progress` row `completed`. Completed rows are immutable. */
  async complete(id: string, expectedVersion?: number): Promise<TaskRecord> {
    return this.mutate(id, expectedVersion, (task) => {
      if (task.status !== 'in_progress') {
        throw new TaskboardError(
          'invalid-transition',
          `task ${id} cannot complete from status ${task.status}`,
        )
      }
      return { ...task, status: 'completed' }
    })
  }

  /** Mark an `in_progress` row `failed`, optionally recording why. */
  async fail(id: string, options?: CloseOptions): Promise<TaskRecord> {
    if (options?.detail !== undefined) checkDetail(options.detail)
    return this.mutate(id, options?.expectedVersion, (task) => {
      if (task.status !== 'in_progress') {
        throw new TaskboardError(
          'invalid-transition',
          `task ${id} cannot fail from status ${task.status}`,
        )
      }
      return { ...task, status: 'failed', detail: options?.detail ?? task.detail }
    })
  }

  /** Mark an `in_progress` row `blocked`, optionally recording why. */
  async blockTask(id: string, options?: CloseOptions): Promise<TaskRecord> {
    if (options?.detail !== undefined) checkDetail(options.detail)
    return this.mutate(id, options?.expectedVersion, (task) => {
      if (task.status !== 'in_progress') {
        throw new TaskboardError(
          'invalid-transition',
          `task ${id} cannot block from status ${task.status}`,
        )
      }
      return { ...task, status: 'blocked', detail: options?.detail ?? task.detail }
    })
  }

  /**
   * Return a `blocked` or `failed` row to `pending` so it can be
   * reassigned. `completed` rows are immutable and refuse this with
   * `immutable`; claiming the requeued row re-checks dependencies.
   */
  async requeue(id: string, expectedVersion?: number): Promise<TaskRecord> {
    return this.mutate(id, expectedVersion, (task) => {
      if (task.status === 'completed') {
        throw new TaskboardError('immutable', `task ${id} is completed and cannot change`)
      }
      if (task.status !== 'blocked' && task.status !== 'failed') {
        throw new TaskboardError(
          'invalid-transition',
          `task ${id} cannot be requeued from status ${task.status}`,
        )
      }
      return { ...task, status: 'pending', owner: null }
    })
  }

  /**
   * Change one `pending` row's owner without starting it (dispatcher
   * pre-assignment). Refuses while dependencies are unmet.
   */
  async assign(id: string, owner: string, expectedVersion?: number): Promise<TaskRecord> {
    checkOwner(owner)
    return this.mutate(id, expectedVersion, (task) => {
      if (task.status === 'completed') {
        throw new TaskboardError('immutable', `task ${id} is completed and cannot change`)
      }
      if (task.status !== 'pending') {
        throw new TaskboardError(
          'invalid-transition',
          `task ${id} cannot be assigned from status ${task.status}`,
        )
      }
      this.requireDependencies(task)
      return { ...task, owner }
    })
  }

  /**
   * Replace one `pending` row's dependency list. Completed rows refuse
   * with `immutable`; re-claiming afterwards re-checks the new wiring.
   * Wiring that would close a loop is refused with `dependency-cycle`, and
   * a row that sits in a loop written by an older build can drop the edge
   * that closes it here.
   */
  async setDependencies(id: string, blockedBy: readonly string[], expectedVersion?: number): Promise<TaskRecord> {
    const next = checkBlockedBy(blockedBy)
    if (next.includes(id)) {
      throw new TaskboardError('invalid-input', `task ${id} cannot depend on itself`)
    }
    return this.mutate(id, expectedVersion, (task) => {
      if (task.status === 'completed') {
        throw new TaskboardError('immutable', `task ${id} is completed and cannot change`)
      }
      this.requireAcyclic(id, next)
      return { ...task, blocked_by: next }
    })
  }

  /**
   * Refuse `blockedBy` for `id` when it would close a dependency loop.
   *
   * Walk `blocked_by` from the proposed predecessors: reaching `id` means the
   * new edge lands back on its own dependent, which no claim could ever start.
   * Only the proposed wiring is checked against the stored graph, so breaking
   * an existing loop (a shorter or empty list) stays possible. `seen` keeps the
   * walk linear on a board that already holds a loop of its own.
   */
  private requireAcyclic(id: string, blockedBy: readonly string[]): void {
    /** Id → the id we reached it from, so a loop can be reported as a path. */
    const reachedFrom = new Map<string, string | undefined>()
    const pending: string[] = []
    for (const dep of blockedBy) {
      if (reachedFrom.has(dep)) continue
      reachedFrom.set(dep, undefined)
      pending.push(dep)
    }
    let cursor = pending.pop()
    while (cursor !== undefined) {
      if (cursor === id) {
        const cycle = [id]
        let step = reachedFrom.get(id)
        while (step !== undefined) {
          cycle.push(step)
          step = reachedFrom.get(step)
        }
        // Close the loop in the report: `id -> ... -> id` reads as the loop it is.
        cycle.push(id)
        throw new TaskboardError(
          'dependency-cycle',
          `task ${id} would close a dependency cycle: ${cycle.join(' -> ')}`,
          { cycle },
        )
      }
      const row = this.tasks.get(cursor)
      if (row !== undefined) {
        for (const dep of row.blocked_by) {
          if (reachedFrom.has(dep)) continue
          reachedFrom.set(dep, cursor)
          pending.push(dep)
        }
      }
      cursor = pending.pop()
    }
  }

  private requireDependencies(task: TaskRecord): void {
    const unmet = task.blocked_by.filter((dep) => {
      const predecessor = this.tasks.get(dep)
      return predecessor === undefined || predecessor.status !== 'completed'
    })
    if (unmet.length > 0) {
      throw new TaskboardError(
        'dependency-blocked',
        `task ${task.id} waits on unfinished predecessors: ${unmet.join(', ')}`,
        { unmet },
      )
    }
  }

  private async mutate(
    id: string,
    expectedVersion: number | undefined,
    next: (task: TaskRecord) => TaskRecord,
  ): Promise<TaskRecord> {
    return this.withLock(async () => {
      await this.load()
      const current = this.tasks.get(id)
      if (current === undefined) throw new TaskboardError('not-found', `unknown task: ${id}`)
      if (current.status === 'completed') {
        throw new TaskboardError('immutable', `task ${id} is completed and cannot change`)
      }
      if (expectedVersion !== undefined && current.version !== expectedVersion) {
        throw new TaskboardError(
          'version-conflict',
          `task ${id} changed underneath you: expected version ${expectedVersion}, stored version ${current.version}`,
          { expectedVersion, actualVersion: current.version },
        )
      }
      const updated: TaskRecord = { ...next(current), version: current.version + 1, updatedAt: nowIso() }
      this.tasks.set(id, updated)
      try {
        await this.persist()
      } catch (error) {
        this.tasks.set(id, current)
        throw error
      }
      return clone(updated)
    })
  }

  /**
   * Run `work` holding the board's exclusive lock file, releasing it on every
   * path including a throw. The lock is what makes the read → check → write
   * sequence atomic across handles and processes; without it a whole-file
   * rewrite from two writers would silently drop one of them.
   */
  private async withLock<T>(work: () => Promise<T>): Promise<T> {
    await mkdir(this.dir, { recursive: true })
    // One record per acquisition: the nonce is how this writer recognises its
    // own lock at release time, and how a peer tells a fresh lock from the one
    // it inspected. Resolved before the create so a crash between create and
    // write is not stretched by a procfs read.
    const owner = await lockOwnerRecord()
    const deadline = Date.now() + this.lockTimeoutMs
    for (;;) {
      if (await this.takeLock(owner) === 'held') {
        if (await this.clearAbandonedLock()) continue
        if (Date.now() >= deadline) {
          throw new TaskboardError(
            'io',
            `taskboard is held by another writer for longer than ${this.lockTimeoutMs} ms: ${this.lockFile}`,
          )
        }
        await sleep(TASKBOARD_LOCK.retryMs)
        continue
      }
      try {
        return await work()
      } finally {
        await this.releaseLock(owner)
      }
    }
  }

  /** Create the lock file exclusively and stamp it; `held` means someone got there first. */
  private async takeLock(owner: LockRecord): Promise<'acquired' | 'held'> {
    let handle: FileHandle
    try {
      handle = await open(this.lockFile, 'wx')
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'EEXIST') return 'held'
      throw new TaskboardError('io', `taskboard lock failed: ${describe(error)}`)
    }
    let failure: unknown
    try {
      await handle.writeFile(`${JSON.stringify(owner)}\n`, 'utf8')
    } catch (error) {
      failure = error
    }
    try {
      await handle.close()
    } catch (error) {
      failure ??= error
    }
    if (failure === undefined) return 'acquired'
    // The file is ours but unstamped: drop it rather than leave a lock nobody
    // owns behind until it ages out.
    await this.releaseLock(owner)
    throw new TaskboardError('io', `taskboard lock failed: ${describe(failure)}`)
  }

  /**
   * Remove our own lock file, retrying briefly and then warning.
   *
   * Release runs from a `finally`, so it cannot throw without replacing the
   * error that caused the unwind. A failed removal is therefore reported, never
   * swallowed, and never takes a peer's lock with it: the record is re-read
   * first and a different nonce means someone legitimately owns the file now.
   */
  private async releaseLock(owner: LockRecord): Promise<void> {
    for (let attempt = 0; ; attempt += 1) {
      let text: string
      try {
        text = await readFile(this.lockFile, 'utf8')
      } catch (error) {
        if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return
        text = ''
      }
      const current = parseLockRecord(text)
      if (current !== undefined && !sameLockRecord(current, owner)) {
        warnLock(
          'release-skipped',
          `taskboard lock ${this.lockFile} belongs to another writer now (pid ${current.pid}); this release leaves it alone`,
        )
        return
      }
      if (current === undefined && text.trim() !== '') {
        // A non-empty file that is not a readable record is not provably ours.
        // Leaving it (it ages out) is cheaper than deleting a peer's lock that
        // was caught mid-write.
        warnLock(
          'release-skipped',
          `taskboard lock ${this.lockFile} does not hold a record this release wrote; leaving it for the age rule`,
        )
        return
      }
      try {
        await rm(this.lockFile, { force: true })
        return
      } catch (error) {
        if (attempt >= TASKBOARD_LOCK.releaseAttempts) {
          warnLock(
            'release-failed',
            `taskboard lock ${this.lockFile} could not be removed after ${TASKBOARD_LOCK.releaseAttempts + 1} attempts (${describe(error)}); the next writer reclaims it once it is older than ${this.lockStaleMs} ms`,
          )
          return
        }
        await sleep(TASKBOARD_LOCK.retryMs)
      }
    }
  }

  /**
   * Remove a lock left by a crashed writer; a live owner is never stolen.
   *
   * The decision is made from the identity inside the file, not from the
   * number alone: a PID that now belongs to an unrelated process cannot hold
   * the board hostage. Locks written before the record existed carry a bare
   * PID and no identity to compare, so they fall back to the mtime age (with a
   * warning) — better a reclaimed lock than a board frozen forever by a
   * recycled number.
   */
  private async clearAbandonedLock(): Promise<boolean> {
    let seen: LockSnapshot
    try {
      seen = await this.snapshotLock()
    } catch (error) {
      // Vanished between the failed open and this read: the lock is already gone.
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return true
      if (error instanceof TaskboardError) throw error
      throw new TaskboardError('io', `taskboard lock check failed: ${describe(error)}`)
    }
    const record = parseLockRecord(seen.text)
    const age = Date.now() - seen.mtimeMs
    const aged = age >= this.lockStaleMs
    if (record === undefined) {
      // A bare PID (or an unreadable record) cannot be attributed to a process,
      // so a live number proves nothing. Age is the only rule available.
      if (!aged) return false
      warnLock(
        'legacy-lock',
        `taskboard lock ${this.lockFile} carries no owner identity; reclaiming it after ${Math.round(age)} ms (stale window ${this.lockStaleMs} ms). A bare-PID lock cannot be told apart from its reuse by another process`,
      )
      return this.reapLock(undefined, seen)
    }
    const state = await lockOwnerState(record)
    if (state === 'live') return false
    if (state === 'unknown') {
      // Another host, or an identity the OS would not let us verify: the lock
      // is not provably held, but it is not provably abandoned either, so it
      // is released only when it is old enough to be a crash artifact.
      if (!aged) return false
      warnLock(
        'unverified-lock',
        `taskboard lock ${this.lockFile} cannot be checked from this host; reclaiming it after ${Math.round(age)} ms (stale window ${this.lockStaleMs} ms)`,
      )
      return this.reapLock(record, seen)
    }
    // The recorded owner is provably gone: this lock is a crash artifact right
    // now, so it is not held hostage until its mtime ages out.
    return this.reapLock(record, seen)
  }

  /**
   * Delete a lock this writer judged abandoned, after confirming the file is
   * still the one that was judged. A lock re-created in the meantime has a new
   * nonce (and usually a new inode), so it survives; deleting it would hand a
   * fresh writer's lock to a third party.
   */
  private async reapLock(record: LockRecord | undefined, seen: LockSnapshot): Promise<boolean> {
    let current: LockSnapshot
    try {
      current = await this.snapshotLock()
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return true
      throw new TaskboardError('io', `taskboard lock check failed: ${describe(error)}`)
    }
    if (current.ino !== seen.ino || current.dev !== seen.dev) return false
    const reparsed = parseLockRecord(current.text)
    const same = record === undefined
      ? current.text === seen.text
      : reparsed !== undefined && sameLockRecord(reparsed, record)
    if (!same) return false
    await rm(this.lockFile, { force: true })
    return true
  }

  private async snapshotLock(): Promise<LockSnapshot> {
    const info = await stat(this.lockFile)
    const text = await readFile(this.lockFile, 'utf8')
    return { text, ino: info.ino, dev: info.dev, mtimeMs: info.mtimeMs }
  }

  private async load(): Promise<void> {
    let info
    try {
      info = await stat(this.file)
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
        this.tasks.clear()
        return
      }
      throw new TaskboardError('io', `taskboard stat failed: ${describe(error)}`)
    }
    if (!info.isFile()) throw new TaskboardError('io', `taskboard path is not a regular file: ${this.file}`)
    if (info.size > TASKBOARD_LIMITS.maxBytes) {
      throw new TaskboardError(
        'too-large',
        `taskboard store is ${info.size} bytes, above the ${TASKBOARD_LIMITS.maxBytes} bound`,
      )
    }
    let text: string
    try {
      text = await readFile(this.file, 'utf8')
    } catch (error) {
      throw new TaskboardError('io', `taskboard read failed: ${describe(error)}`)
    }
    const next = new Map<string, TaskRecord>()
    const lines = text.split('\n')
    lines.forEach((line, index) => {
      if (line.trim() === '') return
      const task = parseLine(line, index + 1)
      if (next.has(task.id)) throw new TaskboardError('integrity', `store.jsonl holds task ${task.id} twice`)
      next.set(task.id, task)
    })
    if (next.size > TASKBOARD_LIMITS.maxTasks) {
      throw new TaskboardError('too-large', `taskboard store holds more than ${TASKBOARD_LIMITS.maxTasks} tasks`)
    }
    this.tasks.clear()
    for (const [id, task] of next) this.tasks.set(id, task)
    this.stampLegacyArrival()
  }

  /**
   * Stamp `seq` onto rows that were written before the arrival marker existed.
   *
   * WHY the file position: a store written by an older build has no arrival
   * numbers, and its file order (sorted by id) is the only order it ever had —
   * so keeping that order and letting new rows follow it is the only way to
   * upgrade without silently reordering a queue. The stamps are in memory
   * until the next persist writes them, which is the upgrade itself.
   */
  private stampLegacyArrival(): void {
    if (![...this.tasks.values()].some((task) => task.seq === undefined)) return
    let index = 0
    for (const [id, task] of this.tasks) {
      index += 1
      this.tasks.set(id, { ...task, seq: task.seq ?? index })
    }
  }

  /** Next arrival number: one past the highest on the board (1 for a new board). */
  private nextSeq(): number {
    let highest = 0
    for (const task of this.tasks.values()) {
      if (task.seq !== undefined && task.seq > highest) highest = task.seq
    }
    return highest + 1
  }

  /**
   * Serialize the whole board (one checksummed JSON object per line) and
   * swap it over `store.jsonl` atomically: hidden `*.tmp` write, fsync,
   * then rename. A failed write leaves the previous store intact.
   */
  private async persist(): Promise<void> {
    const rows: StoredLine[] = [...this.tasks.values()]
      .sort((left, right) => (left.id < right.id ? -1 : 1))
      .map((task) => ({ schema: TASKBOARD_SCHEMA, checksum: checksumOf(task), task }))
    const file = rows.length === 0 ? '' : `${rows.map((row) => JSON.stringify(row)).join('\n')}\n`
    const fileBytes = Buffer.byteLength(file, 'utf8')
    if (fileBytes > TASKBOARD_LIMITS.maxBytes) {
      throw new TaskboardError(
        'too-large',
        `taskboard store would be ${fileBytes} bytes, above the ${TASKBOARD_LIMITS.maxBytes} bound`,
      )
    }
    const dir = dirname(this.file)
    const tmp = join(dir, `.${basename(this.file)}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`)
    try {
      await mkdir(dir, { recursive: true })
      const handle = await open(tmp, 'w')
      try {
        await handle.writeFile(file, 'utf8')
        await handle.sync()
      } finally {
        await handle.close()
      }
    } catch (error) {
      await rm(tmp, { force: true }).catch(() => undefined)
      throw new TaskboardError('io', `taskboard temporary write failed: ${describe(error)}`)
    }
    try {
      await rename(tmp, this.file)
    } catch (error) {
      await rm(tmp, { force: true }).catch(() => undefined)
      throw new TaskboardError('io', `taskboard rename failed: ${describe(error)}`)
    }
    try {
      const dirHandle = await open(dir, 'r')
      try {
        await dirHandle.sync()
      } finally {
        await dirHandle.close()
      }
    } catch {
      // The rename already landed; directory fsync is best-effort on
      // platforms that refuse to open a directory.
    }
  }
}

/** Open (or create) the board at `dir`. Reopening recovers every row. */
export async function openTaskboard(dir: string, options: TaskboardOptions = {}): Promise<TaskBoard> {
  return TaskBoard.open(dir, options)
}

/** Clamp and validate one lock tunable; a bad value is refused, not defaulted. */
function checkLockMs(name: string, value: number | undefined, fallback: number): number {
  if (value === undefined) return fallback
  if (!Number.isFinite(value) || value < 0) {
    throw new TaskboardError('invalid-input', `${name} must be a non-negative number of milliseconds`)
  }
  return value
}

/** The identity stamped into the claim lock, so a PID number is not the whole story. */
interface LockRecord {
  /** Owner process id. */
  pid: number
  /** Per-acquisition random marker; a re-read with a different nonce is a different writer. */
  nonce: string
  /** Owner process start time (epoch ms), compared with this process's own start. */
  startedAt: number
  /** Owner host name; a lock from another host cannot be checked by PID here. */
  host: string
  /** Linux kernel boot id of the owner, when procfs is readable. */
  bootId?: string | undefined
  /** Linux process start tick (field 22 of `/proc/<pid>/stat`) of the owner. */
  startTicks?: string | undefined
}

/** One read of the lock file: its bytes plus the identity that says "this exact file". */
interface LockSnapshot {
  text: string
  ino: number
  dev: number
  mtimeMs: number
}

/**
 * This process's start time, from its own uptime. Only ever compared with
 * values this process wrote, so the small clock skew that comes with an
 * imprecise uptime cannot move it far enough to matter (see the tolerance).
 */
const SELF_STARTED_AT = Date.now() - Math.round(process.uptime() * 1000)

/** Allowance when comparing our own recorded start time with the live estimate. */
const SELF_START_TOLERANCE_MS = 2_000

const SELF_HOST = hostname()

/** The record this process writes into a lock file; a fresh nonce per acquisition. */
async function lockOwnerRecord(): Promise<LockRecord> {
  const identity = await procIdentity(process.pid)
  return {
    pid: process.pid,
    nonce: randomBytes(9).toString('hex'),
    startedAt: SELF_STARTED_AT,
    host: SELF_HOST,
    ...(identity === undefined || identity === 'gone'
      ? {}
      : { bootId: identity.bootId, startTicks: identity.startTicks }),
  }
}

/**
 * Parse a lock file's bytes.
 *
 * `undefined` means "no identity": a bare PID written by an older build, an
 * empty file caught between create and write, or a record that does not carry
 * every field. Callers treat that as unattributable rather than guessing.
 */
function parseLockRecord(text: string): LockRecord | undefined {
  const trimmed = text.trim()
  // A bare PID is valid JSON too (`JSON.parse('123')` is 123), so only an
  // object is treated as a record and everything else as a legacy lock.
  if (!trimmed.startsWith('{')) return undefined
  let candidate: unknown
  try {
    candidate = JSON.parse(trimmed)
  } catch {
    return undefined
  }
  if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) return undefined
  const value = candidate as Record<string, unknown>
  const pid = value['pid']
  const nonce = value['nonce']
  const startedAt = value['startedAt']
  const host = value['host']
  if (typeof pid !== 'number' || !Number.isSafeInteger(pid) || pid <= 0) return undefined
  if (typeof nonce !== 'string' || nonce === '') return undefined
  if (typeof startedAt !== 'number' || !Number.isFinite(startedAt) || startedAt <= 0) return undefined
  if (typeof host !== 'string' || host === '') return undefined
  const bootId = typeof value['bootId'] === 'string' ? value['bootId'] : undefined
  const startTicks = typeof value['startTicks'] === 'string' ? value['startTicks'] : undefined
  return {
    pid,
    nonce,
    startedAt,
    host,
    ...(bootId === undefined ? {} : { bootId }),
    ...(startTicks === undefined ? {} : { startTicks }),
  }
}

/** True when two records describe the same acquisition (every field agrees). */
function sameLockRecord(left: LockRecord, right: LockRecord): boolean {
  return (
    left.pid === right.pid &&
    left.nonce === right.nonce &&
    left.startedAt === right.startedAt &&
    left.host === right.host &&
    left.bootId === right.bootId &&
    left.startTicks === right.startTicks
  )
}

/**
 * What the process that owns `record.pid` is, now.
 *
 * `live` — the recorded owner is still running; the lock must not be touched.
 * `dead` — that process is provably gone (or its number belongs to a different
 * process now); the lock is a crash artifact. `unknown` — the host differs, or
 * the OS refused to answer, and no conclusion is drawn.
 *
 * Known limit, off Linux: procfs is where a foreign PID's birth identity comes
 * from, so on another platform a reused number that is alive is answered `live`
 * (fail closed — a stranger's lock is never stolen). Such a lock then blocks
 * until it is removed by hand; the platform has no identity to compare.
 */
async function lockOwnerState(record: LockRecord): Promise<'live' | 'dead' | 'unknown'> {
  if (record.host !== SELF_HOST) return 'unknown'
  if (record.pid === process.pid) {
    // Ours? Then we know our own start time without asking the OS. A matching
    // start time means another mutation in this process is mid-flight; a
    // different one means this number belonged to an earlier, dead process.
    return Math.abs(record.startedAt - SELF_STARTED_AT) <= SELF_START_TOLERANCE_MS ? 'live' : 'dead'
  }
  if (record.bootId !== undefined && record.startTicks !== undefined) {
    const current = await procIdentity(record.pid)
    if (current === 'gone') return 'dead'
    if (current !== undefined) {
      // Same number, different process birth: the recorded owner is gone and
      // its number has been reused, so the lock is abandoned.
      return current.bootId === record.bootId && current.startTicks === record.startTicks ? 'live' : 'dead'
    }
    // Procfs unreadable for another reason: fall through to signals.
  }
  try {
    process.kill(record.pid, 0)
    return 'live'
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code
    if (code === 'ESRCH') return 'dead'
    // EPERM: the process exists but cannot be signalled. Anything else is an
    // answer we do not understand, so the lock is left alone.
    return code === 'EPERM' ? 'live' : 'unknown'
  }
}

/**
 * Kernel boot id and process start tick, which together identify one process
 * lifetime on Linux; a bare PID does not. `gone` when the process no longer
 * exists, `undefined` when the answer is unavailable (other platforms,
 * unreadable procfs).
 */
async function procIdentity(pid: number): Promise<{ bootId: string; startTicks: string } | 'gone' | undefined> {
  if (process.platform !== 'linux') return undefined
  let statText: string
  try {
    statText = await readFile(`/proc/${pid}/stat`, 'utf8')
  } catch (error) {
    return (error as NodeJS.ErrnoException)?.code === 'ENOENT' ? 'gone' : undefined
  }
  // `comm` is parenthesised and may itself contain spaces or ')', so the fields
  // only line up after its last closing parenthesis. Field 22 (starttime) is
  // then index 19 of what follows.
  const close = statText.lastIndexOf(')')
  if (close < 0) return undefined
  const fields = statText.slice(close + 1).trim().split(/\s+/)
  const startTicks = fields[19]
  if (startTicks === undefined || !/^\d+$/.test(startTicks)) return undefined
  let bootId: string
  try {
    bootId = (await readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim()
  } catch {
    return undefined
  }
  if (bootId === '') return undefined
  return { bootId, startTicks }
}

/** Report a lock decision the operator may need to know about, without failing the caller. */
function warnLock(code: string, message: string): void {
  process.emitWarning(message, { type: 'TaskboardLockWarning', code })
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
