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
import { type CloseOptions, type CreateTaskInput, type TaskboardOptions, type TaskRecord } from './types.js';
export type { CloseOptions, CreateTaskInput, TaskRecord, TaskStatus, TaskboardOptions } from './types.js';
export { TASKBOARD_LIMITS, TASKBOARD_LOCK, TASKBOARD_LOCK_FILE, TASKBOARD_SCHEMA, TASKBOARD_STORE_FILE } from './types.js';
export { assertTaskRecord } from './types.js';
/** Machine-readable failure reasons; every method throws only these. */
export type TaskboardErrorCode = 'duplicate-id' | 'not-found' | 'version-conflict' | 'invalid-transition' | 'immutable' | 'dependency-blocked' | 'dependency-cycle' | 'invalid-input' | 'too-large' | 'io' | 'integrity';
/** Error thrown by every `TaskBoard` failure, with a stable `code`. */
export declare class TaskboardError extends Error {
    readonly code: TaskboardErrorCode;
    /** The version the caller passed as its CAS guard, when relevant. */
    readonly expectedVersion?: number | undefined;
    /** The version actually stored, when relevant. */
    readonly actualVersion?: number | undefined;
    /** Dependency ids that are missing or not completed, for `dependency-blocked`. */
    readonly unmet?: readonly string[] | undefined;
    /** The loop as `X -> Y -> X`, for `dependency-cycle`. */
    readonly cycle?: readonly string[] | undefined;
    constructor(code: TaskboardErrorCode, message: string, extra?: {
        expectedVersion?: number | undefined;
        actualVersion?: number | undefined;
        unmet?: readonly string[] | undefined;
        cycle?: readonly string[] | undefined;
    });
}
/** Returned alongside a snapshot so callers can distinguish stale reads. */
export interface TaskSnapshot {
    task: TaskRecord;
}
/**
 * One durable board: one directory, one `store.jsonl`, every mutation
 * persisted before it returns. Every mutation re-reads the store under the
 * board's exclusive lock, so two handles (in one process or several) can
 * never both win the same claim and cannot drop each other's rows.
 */
export declare class TaskBoard {
    private readonly dir;
    private readonly file;
    private readonly lockFile;
    private readonly lockTimeoutMs;
    private readonly lockStaleMs;
    private readonly tasks;
    private constructor();
    /** Open the board at `dir`, creating it (empty) when no store exists. */
    static open(dir: string, options?: TaskboardOptions): Promise<TaskBoard>;
    /** Directory holding `store.jsonl`. */
    get directory(): string;
    /** Number of rows on the board. */
    get size(): number;
    /**
     * Re-read `store.jsonl` so this handle's `get`/`list` see rows another
     * handle wrote. Mutations already re-read under the lock; this is for
     * read-only observers.
     */
    reload(): Promise<void>;
    /** Read one row; throws `not-found` for an unknown id. The result is a copy. */
    get(id: string): TaskRecord;
    /** True when a row with this id exists; never throws. */
    has(id: string): boolean;
    /** List every row, sorted by id. Each entry is a copy. */
    list(): TaskRecord[];
    /**
     * List every row in arrival order (`seq`, then id), each entry a copy.
     *
     * WHY a second order: `list()` is sorted by id for a deterministic read,
     * but a queue is ordered by arrival. `seq` is persisted on the row, so this
     * order is the same before and after a restart — which the file order is
     * not, because rows are written sorted by id.
     */
    arrival(): TaskRecord[];
    /**
     * Create one `pending`, unowned row. The id must be globally unique on
     * this board — across handles and restarts, because the duplicate check
     * runs against the store under the lock; a duplicate fails with
     * `duplicate-id` and changes nothing.
     */
    create(input: CreateTaskInput): Promise<TaskRecord>;
    /**
     * Claim a `pending` row: assign `owner` and move it to `in_progress`.
     * Refuses while any `blocked_by` predecessor is missing or not
     * `completed` (`dependency-blocked`), and refuses a stale CAS guard
     * (`version-conflict`).
     */
    claim(id: string, owner: string, expectedVersion?: number): Promise<TaskRecord>;
    /** Mark an `in_progress` row `completed`. Completed rows are immutable. */
    complete(id: string, expectedVersion?: number): Promise<TaskRecord>;
    /** Mark an `in_progress` row `failed`, optionally recording why. */
    fail(id: string, options?: CloseOptions): Promise<TaskRecord>;
    /** Mark an `in_progress` row `blocked`, optionally recording why. */
    blockTask(id: string, options?: CloseOptions): Promise<TaskRecord>;
    /**
     * Return a `blocked` or `failed` row to `pending` so it can be
     * reassigned. `completed` rows are immutable and refuse this with
     * `immutable`; claiming the requeued row re-checks dependencies.
     */
    requeue(id: string, expectedVersion?: number): Promise<TaskRecord>;
    /**
     * Change one `pending` row's owner without starting it (dispatcher
     * pre-assignment). Refuses while dependencies are unmet.
     */
    assign(id: string, owner: string, expectedVersion?: number): Promise<TaskRecord>;
    /**
     * Replace one `pending` row's dependency list. Completed rows refuse
     * with `immutable`; re-claiming afterwards re-checks the new wiring.
     * Wiring that would close a loop is refused with `dependency-cycle`, and
     * a row that sits in a loop written by an older build can drop the edge
     * that closes it here.
     */
    setDependencies(id: string, blockedBy: readonly string[], expectedVersion?: number): Promise<TaskRecord>;
    /**
     * Refuse `blockedBy` for `id` when it would close a dependency loop.
     *
     * Walk `blocked_by` from the proposed predecessors: reaching `id` means the
     * new edge lands back on its own dependent, which no claim could ever start.
     * Only the proposed wiring is checked against the stored graph, so breaking
     * an existing loop (a shorter or empty list) stays possible. `seen` keeps the
     * walk linear on a board that already holds a loop of its own.
     */
    private requireAcyclic;
    private requireDependencies;
    private mutate;
    /**
     * Run `work` holding the board's exclusive lock file, releasing it on every
     * path including a throw. The lock is what makes the read → check → write
     * sequence atomic across handles and processes; without it a whole-file
     * rewrite from two writers would silently drop one of them.
     */
    private withLock;
    /** Create the lock file exclusively and stamp it; `held` means someone got there first. */
    private takeLock;
    /**
     * Remove our own lock file, retrying briefly and then warning.
     *
     * Release runs from a `finally`, so it cannot throw without replacing the
     * error that caused the unwind. A failed removal is therefore reported, never
     * swallowed, and never takes a peer's lock with it: the record is re-read
     * first and a different nonce means someone legitimately owns the file now.
     */
    private releaseLock;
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
    private clearAbandonedLock;
    /**
     * Delete a lock this writer judged abandoned, after confirming the file is
     * still the one that was judged. A lock re-created in the meantime has a new
     * nonce (and usually a new inode), so it survives; deleting it would hand a
     * fresh writer's lock to a third party.
     */
    private reapLock;
    private snapshotLock;
    private load;
    /**
     * Stamp `seq` onto rows that were written before the arrival marker existed.
     *
     * WHY the file position: a store written by an older build has no arrival
     * numbers, and its file order (sorted by id) is the only order it ever had —
     * so keeping that order and letting new rows follow it is the only way to
     * upgrade without silently reordering a queue. The stamps are in memory
     * until the next persist writes them, which is the upgrade itself.
     */
    private stampLegacyArrival;
    /** Next arrival number: one past the highest on the board (1 for a new board). */
    private nextSeq;
    /**
     * Serialize the whole board (one checksummed JSON object per line) and
     * swap it over `store.jsonl` atomically: hidden `*.tmp` write, fsync,
     * then rename. A failed write leaves the previous store intact.
     */
    private persist;
}
/** Open (or create) the board at `dir`. Reopening recovers every row. */
export declare function openTaskboard(dir: string, options?: TaskboardOptions): Promise<TaskBoard>;
//# sourceMappingURL=store.d.ts.map