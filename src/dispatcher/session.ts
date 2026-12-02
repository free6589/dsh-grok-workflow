/**
 * L1 dispatcher session: start/stop/resume over the persistent `TaskBoard`.
 *
 * The session is the only place that applies policy decisions to a board. The
 * policy (`policy.ts`) stays pure — it decides, this session applies — so the
 * gate can call the policy without owning any state, and the session owns the
 * state without deciding anything itself.
 *
 * Round-57: this session no longer owns a memory `Map` or a self-made
 * `board.json`. It holds a `TaskBoard` (persisted as `store.jsonl`: jsonl +
 * sha-256 + tmp+rename — see `src/taskboard/store.ts`) and reads it through
 * the round-56 `boardReader(board)` adapter (`board-reader.ts`), so the policy
 * still sees the `TaskReader` it expects (`has` straight through, missing
 * `get` as `undefined`, `in_progress→running` / `failed→blocked` translation).
 * The pre-round-57 `board.json` format is neither read nor written: the
 * unified persistence format is `store.jsonl`.
 *
 * Async choice: `TaskBoard` opens and writes are all async, so `handle`,
 * `handleRaw`, `stop` and `resume` are async too — each awaits the board open
 * (lazy: the first call opens it) and then the board write before returning.
 * `createDispatcherSession` keeps its sync signature (construct + `start()`,
 * which touches no disk state except clearing a stale store file — see
 * below). WHY lazy-open instead of a separate `await session.ready()`: there
 * is no second init call for callers to forget; every entry point ensures the
 * board exactly once. Callers must `await` each handle (documented on the
 * methods); un-awaited concurrent handles are serialized FIFO (W-P2-3), so
 * the last-issued intent decides against the state the earlier ones wrote.
 *
 * Field placement (no silent drops):
 * - `id`/`title`-on-create/`status`/`owner`/`detail` live on the board — truth.
 * - `objective` (create/update) and `title` edits (update-pending) have nowhere
 *   to land: the store has no objective column and no title edit, and this
 *   round must not change the store contract. They live in a session-side
 *   memory overlay, merged into every `get`/`list` read. WHY the overlay
 *   instead of refusing: refusing would break the four-op whitelist the gate
 *   already relies on (`update-pending` with an objective is a legal intent);
 *   silently dropping would lie about what was recorded. The overlay is
 *   honestly process-local — a restarted process keeps board truth and loses
 *   only these patches — and `resume()` documents that by clearing it.
 * - `blockedReason` maps to the board `detail` in both directions; `verdict`
 *   is never written (the policy refuses verdict writes before apply).
 * - `mark-blocked` on an unowned pending row claims it first under the holder
 *   `dispatcher`: the board has no pending→blocked edge (claim is required),
 *   and the intent names no owner. WHY a holder instead of overlaying: the
 *   blocked state then really persists and reclaims naturally via reassign;
 *   the holder name says who staged it. Owned rows claim under their owner.
 * - `create` with an empty-string owner stays unowned: the board requires a
 *   non-empty owner and the policy does not refuse it, so collapsing (not
 *   throwing) keeps the allowed intent truthful.
 * - `creator` (who asked for the task, vs `owner` who executes it) has no
 *   board column either, so it rides the same overlay. Results are routed
 *   with `resultRecipient`, which prefers the creator: an owner changes on
 *   reassignment, the creator never does.
 * - Queue order is the board's `seq`, not the store file order: `list()` is
 *   sorted by id for a stable read while `pending()` is FIFO, and both
 *   survive a restart because `seq` is persisted on the row.
 *
 * Lifecycle: `start()` opens fresh (clears the overlay; directory sessions
 * also remove a stale `store.jsonl` so the next open starts empty — same net
 * effect as the old memory clear plus overwrite-on-persist; use `resume()`
 * for existing state, never `start()`), `stop()` deactivates (board already
 * persisted every write, so there is nothing to flush) and removes a
 * memory-only session's ephemeral backing, `resume()` reopens the persisted
 * board and reactivates. While inactive every intent is refused with
 * `invalid:session-inactive`. A corrupt store throws from `resume()` and the
 * session stays inactive — fail closed, never guess at the board.
 */

import { rmSync } from 'node:fs'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { TaskBoard, TASKBOARD_STORE_FILE, TaskboardError } from '../taskboard/store.js'
import { boardReader } from './board-reader.js'
import {
  decideIntent,
  decideRawIntent,
  type DispatcherDecision,
  type DispatcherEffect,
  type DispatcherIntent,
  type DispatcherTask,
  type TaskReader,
} from './policy.js'

/** What `resume()` found on disk. */
export interface DispatcherResumeResult {
  /** True when a store existed and loaded; false when starting empty. */
  restored: boolean
  /** Number of tasks on the board after resume. */
  tasks: number
  /**
   * Number of `pending` rows after resume, i.e. the length of the restored
   * queue. Same order as {@link DispatcherSession.pending}.
   */
  pending: number
  /** Where the board persists (undefined for memory-only sessions). */
  path?: string
}

/**
 * Memory overlay for fields the board cannot store.
 *
 * WHY this exists: the dispatcher policy allows `create` with an `objective`
 * and a new `creator`, and `update-pending` with a new `title`/`objective`, but
 * `TaskBoard` rows (`TaskRecord`) have none of those columns — and this round
 * must not change the store contract. So these patches live here, in
 * this process only, applied over every adapter read. Board truth always
 * wins on conflict; the overlay only fills the gaps the board cannot hold. A
 * restart keeps board truth and drops the overlay — that asymmetry is
 * deliberate and documented, never a silent field loss.
 */
interface SessionOverlay {
  /** Objective text recorded at create/update time (board has no column). */
  objective?: string | undefined
  /** Title patch from update-pending (store has no title edit). */
  title?: string | undefined
  /**
   * Full subagent path of the agent that asked for the task (board has no
   * column). Recorded so `resultRecipient` can route the result back to the
   * creator instead of the current owner.
   */
  creator?: string | undefined
}

/**
 * The L1 steward session.
 *
 * Lifecycle: `start()` opens fresh, `stop()` deactivates, `resume()` reloads
 * the persisted board and reactivates. While inactive every intent is refused
 * with `invalid:session-inactive` — a stopped steward records nothing. Every
 * mutating entry is async: await it, then the board (and the overlay) already
 * reflect the decision.
 */
export class DispatcherSession implements TaskReader {
  private readonly boardDir: string | undefined
  private board: TaskBoard | undefined
  /** Ephemeral backing for memory-only sessions; removed on `stop()`. */
  private memDir: string | undefined
  /** Memory overlay for objective/title patches the board cannot store. */
  private readonly overlays = new Map<string, SessionOverlay>()
  private active = false
  /**
   * W-P2-3: FIFO chain serializing `handle`/`handleRaw`, one decide-then-apply
   * at a time.
   *
   * WHY: the decision reads the live board and the effect writes it, so two
   * concurrent intents each decided against stale state and the later write
   * silently overwrote the earlier one — a same-id create pair both answered
   * ok while one insert was swallowed, and an intent that depended on a
   * concurrent create was refused task-missing although the create succeeded.
   * A single promise chain is the whole mechanism (same shape as loop.ts's
   * FIFO queue): every entry appends behind the previous one, and a failed
   * body never poisons the chain because the chain itself is reset to a
   * resolved promise either way.
   */
  private mutex: Promise<void> = Promise.resolve()

  /**
   * Run `body` after every intent queued before it has finished, success or
   * failure. The returned promise carries the body's own outcome; the chain
   * does not, so one refused intent cannot refuse its neighbours.
   */
  private serialize<T>(body: () => Promise<T>): Promise<T> {
    const run = this.mutex.then(body, body)
    this.mutex = run.then(() => undefined, () => undefined)
    return run
  }

  constructor(boardDir?: string) {
    this.boardDir = boardDir
  }

  /** True while the session accepts intents. */
  get isActive(): boolean {
    return this.active
  }

  /** Directory holding `store.jsonl` (undefined for memory-only sessions). */
  get path(): string | undefined {
    return this.boardDir
  }

  /** TaskReader surface, so policy decisions read this session directly. */
  get(id: string): DispatcherTask | undefined {
    const board = this.board
    if (board === undefined) return undefined
    const task = boardReader(board).get(id)
    if (task === undefined) return undefined
    return this.applyOverlay(task)
  }

  /** TaskReader surface. */
  has(id: string): boolean {
    return this.board?.has(id) ?? false
  }

  /**
   * Current board contents, sorted by id for determinism, with the memory
   * overlay applied. Rows carrying `objective` or a patched `title` show this
   * process's overlay values — a restarted process shows board truth until
   * the overlay is re-recorded.
   */
  list(): DispatcherTask[] {
    const board = this.board
    if (board === undefined) return []
    const read = boardReader(board)
    return board
      .list()
      .flatMap((record) => {
        const task = read.get(record.id)
        return task === undefined ? [] : [this.applyOverlay(task)]
      })
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  }

  /**
   * The pending queue in arrival order.
   *
   * WHY this order and not `list()`'s: a queue is FIFO. The arrival number is
   * on the board row (`TaskRecord.seq`), so a resumed session hands back the
   * same order it left behind — which the store file order cannot, because
   * rows are persisted sorted by id. Overlay fields apply here exactly as in
   * `list()`.
   */
  pending(): DispatcherTask[] {
    const board = this.board
    if (board === undefined) return []
    const read = boardReader(board)
    return board.arrival().flatMap((record) => {
      if (record.status !== 'pending') return []
      const task = read.get(record.id)
      return task === undefined ? [] : [this.applyOverlay(task)]
    })
  }

  /**
   * Open the session with an empty board.
   *
   * Clears the overlay and drops any open board handle; directory sessions
   * also remove a stale `store.jsonl` so the lazily reopened board starts
   * empty. For existing persisted state use `resume()`, never `start()`.
   */
  start(): void {
    this.overlays.clear()
    this.board = undefined
    if (this.memDir !== undefined) {
      rmSync(this.memDir, { recursive: true, force: true })
      this.memDir = undefined
    } else if (this.boardDir !== undefined) {
      // Fresh means fresh: without this, the lazy reopen below would reload
      // the previous run's rows. Missing file is the common case (force).
      // Any other IO problem surfaces later at open/handle time — start()
      // itself never throws, same as before.
      try {
        rmSync(join(this.boardDir, TASKBOARD_STORE_FILE), { force: true })
      } catch {
        // Fall through: open/handle reports the real problem.
      }
    }
    this.active = true
  }

  /**
   * Deactivate the session.
   *
   * Deactivation itself is synchronous (a handle issued after `stop()`
   * returns is still refused); the returned promise only covers removing a
   * memory-only session's ephemeral backing. The board needs no flush: every
   * write already persisted before its handle returned.
   *
   * WHY clear the overlay and drop the board handle here: `stop` means
   * "close up and clear the floor" — reads after stop must see nothing
   * (inactive refuses writes, reads carry no stale rows), and a restart
   * reloads persisted truth via `resume()`, never via a leftover handle.
   */
  async stop(): Promise<void> {
    this.active = false
    // Clear the floor: drop the overlay and the board handle so post-stop
    // reads are empty and a restart goes through resume() (persisted truth).
    this.overlays.clear()
    this.board = undefined
    if (this.memDir !== undefined) {
      const dir = this.memDir
      this.memDir = undefined
      await rm(dir, { recursive: true, force: true })
    }
  }

  /**
   * Reopen the session from the persisted board.
   *
   * No store yet means a first start: the session activates with an empty
   * board and reports `restored: false`. A corrupt store throws and the
   * session stays inactive — fail closed, never guess at the board. The
   * memory overlay is cleared: board truth survives the restart, overlay
   * patches do not (see the `SessionOverlay` note above).
   */
  async resume(): Promise<DispatcherResumeResult> {
    if (this.boardDir === undefined) {
      this.overlays.clear()
      this.board = undefined
      if (this.memDir !== undefined) {
        const dir = this.memDir
        this.memDir = undefined
        await rm(dir, { recursive: true, force: true })
      }
      this.active = true
      return { restored: false, tasks: 0, pending: 0 }
    }
    let restored: boolean
    try {
      await stat(join(this.boardDir, TASKBOARD_STORE_FILE))
      restored = true
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
        restored = false
      } else {
        throw error
      }
    }
    // Open before activating: a corrupt store throws here and the session
    // stays inactive.
    const board = await TaskBoard.open(this.boardDir)
    this.board = board
    this.overlays.clear()
    this.active = true
    return { restored, tasks: board.size, pending: this.pending().length, path: this.boardDir }
  }

  /**
   * Decide one typed intent and, when allowed, apply its effect to the board.
   *
   * Refusals change nothing. Allowed intents persist before this returns, so
   * a crash loses at most nothing already answered — and an immediate read
   * already reflects the decision.
   */
  async handle(intent: DispatcherIntent): Promise<DispatcherDecision> {
    // The inactive check rides inside the queue: an intent that waited behind
    // an earlier one is judged against the state it will actually write, and a
    // stop() that lands while it waits still refuses it instead of letting it
    // write into a dropped board.
    return this.serialize(async () => {
      if (!this.active) {
        const id = 'id' in intent ? intent.id : undefined
        return {
          ok: false,
          op: intent.op,
          ...(id === undefined ? {} : { id }),
          code: 'invalid:session-inactive',
          message: `dispatcher refused ${intent.op}: session is not active (先 start/resume 再记事)`,
        }
      }
      const board = await this.ensureBoard()
      const decision = decideIntent(this, intent)
      if (decision.ok) {
        await this.applyEffect(decision.effect, board)
      }
      return decision
    })
  }

  /**
   * Decide one untyped (gate-side JSON) intent and apply it when allowed.
   *
   * Same decide-then-persist rule as {@link handle}; unknown operations and
   * verdict writes are refused before anything is touched.
   */
  async handleRaw(raw: Record<string, unknown>): Promise<DispatcherDecision> {
    // Same queue as {@link handle}: one decide-then-apply at a time (W-P2-3).
    return this.serialize(async () => {
      if (!this.active) {
        const op = typeof raw['op'] === 'string' ? (raw['op'] as string) : String(raw['op'])
        const id = typeof raw['id'] === 'string' ? (raw['id'] as string) : undefined
        return {
          ok: false,
          op,
          ...(id === undefined ? {} : { id }),
          code: 'invalid:session-inactive',
          message: `dispatcher refused ${op}: session is not active (先 start/resume 再记事)`,
        }
      }
      const board = await this.ensureBoard()
      const decision = decideRawIntent(this, raw)
      if (decision.ok) {
        await this.applyEffect(decision.effect, board)
      }
      return decision
    })
  }

  /**
   * Open (once) and return the writable board.
   *
   * Directory sessions open their real directory; memory-only sessions open a
   * session-private ephemeral directory that `stop()` removes. Either way the
   * board persists every mutation before the applying handle returns.
   */
  private async ensureBoard(): Promise<TaskBoard> {
    if (this.board === undefined) {
      if (this.boardDir === undefined) {
        this.memDir = await mkdtemp(join(tmpdir(), 'dispatcher-mem-'))
        this.board = await TaskBoard.open(this.memDir)
      } else {
        this.board = await TaskBoard.open(this.boardDir)
      }
    }
    return this.board
  }

  private applyOverlay(task: DispatcherTask): DispatcherTask {
    const overlay = this.overlays.get(task.id)
    if (overlay === undefined) return task
    const next: DispatcherTask = { ...task }
    if (overlay.title !== undefined) next.title = overlay.title
    if (overlay.objective !== undefined) next.objective = overlay.objective
    if (overlay.creator !== undefined) next.creator = overlay.creator
    return next
  }

  private async applyEffect(effect: DispatcherEffect, board: TaskBoard): Promise<void> {
    if (effect.kind === 'insert') {
      try {
        await board.create({ id: effect.task.id, title: effect.task.title })
      } catch (error) {
        // The policy already refused duplicates against this board, so this
        // fires only when an outside writer won the id first: keep their
        // truth, record nothing, stay silent only about OUR write.
        if (error instanceof TaskboardError && error.code === 'duplicate-id') return
        throw error
      }
      if (effect.task.owner !== undefined && effect.task.owner !== '') {
        await board.assign(effect.task.id, effect.task.owner)
      }
      if (effect.task.objective !== undefined || effect.task.creator !== undefined) {
        const overlay: SessionOverlay = {}
        if (effect.task.objective !== undefined) overlay.objective = effect.task.objective
        if (effect.task.creator !== undefined) overlay.creator = effect.task.creator
        this.overlays.set(effect.task.id, overlay)
      }
      return
    }
    const patch = effect.patch
    if (patch.owner === undefined && patch.status === undefined) {
      // update-pending: title/objective only, and the store holds neither —
      // overlay exclusively (see SessionOverlay). No board write at all.
      const prev = this.overlays.get(effect.id) ?? {}
      const next: SessionOverlay = { ...prev }
      if (patch.title !== undefined) next.title = patch.title
      if (patch.objective !== undefined) next.objective = patch.objective
      this.overlays.set(effect.id, next)
      return
    }
    if (typeof patch.owner === 'string' && patch.owner !== '') {
      // Reassign — reclaim included: a blocked/failed row returns to pending
      // first (which also hides its old detail from the adapter read, exactly
      // the "reason cleared" the policy decided), then takes the new owner.
      const current = board.get(effect.id)
      if (current.status === 'blocked' || current.status === 'failed') {
        await board.requeue(effect.id)
      }
      await board.assign(effect.id, patch.owner)
      return
    }
    if (patch.status === 'blocked') {
      // mark-blocked: the board has no pending→blocked edge, so stage it
      // through claim+block with the row's owner — or the session holder when
      // the intent named none (see the module note). Detail carries the
      // reason back through the adapter as blockedReason, reload-safe.
      const reason = typeof patch.blockedReason === 'string' ? patch.blockedReason : ''
      const detail = reason === '' ? undefined : { detail: reason }
      const current = board.get(effect.id)
      if (current.status === 'pending') {
        const holder = current.owner ?? 'dispatcher'
        try {
          await board.claim(effect.id, holder)
        } catch (error) {
          // Raced into in_progress between decide and apply: claim is no
          // longer needed, block directly below.
          if (!(error instanceof TaskboardError && error.code === 'invalid-transition')) throw error
        }
      }
      await board.blockTask(effect.id, detail)
    }
    // No other patch shape leaves the policy: update-pending, reassign and
    // mark-blocked are all handled above.
  }
}
