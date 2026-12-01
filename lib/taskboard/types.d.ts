/**
 * Taskboard schema v1: the durable shape of one task row.
 *
 * A `TaskRecord` is the truth-layer row for two-level team management: the
 * upper level (dispatcher/lead) creates rows with `blocked_by` wiring, the
 * lower level (workers) moves them through the state machine, and the file on
 * disk — never memory — decides who owns what. `version` starts at 1 and
 * increases by exactly one per mutation; it is the compare-and-swap token
 * that makes claim races explicit instead of last-writer-wins.
 *
 * Semantics follow the dsh-agent-team shared task board: tasks are created
 * unowned (`owner: null`, `status: pending`), claimed with a revision guard
 * (CAS), moved `pending → in_progress → completed|failed|blocked`, requeued
 * `blocked → pending`, and `completed` rows are immutable. `blocked_by` ids
 * gate claiming: a task whose predecessors are not all `completed` cannot
 * start. The board persists every row (id/owner/status/version/dependencies)
 * to `store.jsonl` so a reopen of the same directory recovers all of it.
 *
 * Order: the store file is written sorted by id, so the file order is not the
 * arrival order. Every row therefore carries its own `seq` (see `TaskRecord`),
 * which is what a queue reads: pending rows come out in the order they were
 * created, before and after a restart alike.
 */
/** Lifecycle states (dsh-agent-team: pending → in_progress → completed). */
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'failed' | 'blocked';
/** Schema tag written on every store line; readers refuse anything else. */
export declare const TASKBOARD_SCHEMA: "grok-workflow.taskboard/v1";
/** Store file name inside the board directory. */
export declare const TASKBOARD_STORE_FILE: "store.jsonl";
/**
 * Cross-process claim lock: every mutation takes an exclusive lock file for
 * the duration of re-read → apply → persist, so two workers cannot both
 * observe the same version and both write.
 *
 * The file records its owner as `{pid, nonce, startedAt, host}` — plus the
 * kernel boot id and process start tick on Linux — because a PID alone is
 * reused: a crashed writer's number can belong to an unrelated process by the
 * time the next writer looks, and a live stranger would then hold the board
 * forever. A reaper compares the recorded identity with the process that owns
 * the number now and reclaims the lock only when they disagree. Locks from
 * builds that stored a bare PID carry no identity to compare, so those are
 * reclaimed once they are older than `defaultStaleMs`, with a warning.
 */
export declare const TASKBOARD_LOCK: {
    /** How long a writer waits for the lock before failing with `io`. */
    readonly defaultTimeoutMs: 5000;
    /** Age after which an unreleased lock is considered abandoned. */
    readonly defaultStaleMs: 5000;
    /** Delay between lock attempts while another writer holds it. */
    readonly retryMs: 4;
    /** Extra attempts to remove the lock file on release before warning. */
    readonly releaseAttempts: 2;
};
/** Lock file name inside the board directory (one per board). */
export declare const TASKBOARD_LOCK_FILE: ".store.jsonl.lock";
/** Per-board tunables; the defaults are the documented policy. */
export interface TaskboardOptions {
    /** Milliseconds to wait for the claim lock; defaults to {@link TASKBOARD_LOCK}. */
    lockTimeoutMs?: number | undefined;
    /** Milliseconds before an unreleased lock is abandoned; defaults to {@link TASKBOARD_LOCK}. */
    lockStaleMs?: number | undefined;
}
/** Structural ceilings so one row cannot grow the store without limit. */
export declare const TASKBOARD_LIMITS: {
    /** Maximum whole-file size read or written. */
    readonly maxBytes: 1048576;
    /** Maximum tasks per board. */
    readonly maxTasks: 1024;
    /** Maximum characters of a task id. */
    readonly idChars: 200;
    /** Maximum characters of a title. */
    readonly titleChars: 600;
    /** Maximum characters of an owner name. */
    readonly ownerChars: 200;
    /** Maximum dependency ids per task. */
    readonly blockedByItems: 64;
    /** Maximum characters of a failure/block detail. */
    readonly detailChars: 2000;
};
/** One durable task row (schema v1). */
export interface TaskRecord {
    /** Globally unique within the board (enforced at create time). */
    id: string;
    /** Human-readable title. */
    title: string;
    /** Lifecycle state; see the module header for the machine. */
    status: TaskStatus;
    /** Claiming agent, or `null` while unowned. */
    owner: string | null;
    /** Ids that must be `completed` before this task may be claimed. */
    blocked_by: string[];
    /** CAS token: starts at 1, +1 per mutation. */
    version: number;
    /**
     * Arrival order on this board: 1 for the first row created, +1 per create,
     * never reused. Assigned under the claim lock from the highest `seq` on
     * disk, so arrival order survives a restart — the row order in the store
     * file does not (rows are persisted sorted by id).
     *
     * Absent on rows written before the field existed. `load()` stamps those
     * from the file position (which was the only order such a store had), and
     * the next persist writes the stamps back, so a legacy store upgrades
     * without losing or reordering a queue.
     */
    seq?: number | undefined;
    /** ISO-8601 creation time. */
    createdAt: string;
    /** ISO-8601 time of the latest mutation. */
    updatedAt: string;
    /** Failure/block reason, or `null` when none was recorded. */
    detail: string | null;
}
/** Input accepted by `TaskBoard.create`. */
export interface CreateTaskInput {
    id: string;
    title: string;
    blocked_by?: readonly string[] | undefined;
}
/** Optional per-call guard: the mutation applies only at this version. */
export interface CasOptions {
    /**
     * The version the caller read. Omitted means "apply to whatever the row is
     * now": the board re-reads under the lock, so the write lands on the current
     * row instead of failing a stale read. Pass it when a stale read must fail
     * (`version-conflict`) rather than be applied.
     */
    expectedVersion?: number | undefined;
}
/** Options for `fail` / `blockTask`, which may record a reason. */
export interface CloseOptions extends CasOptions {
    detail?: string | undefined;
}
/** Narrow `unknown` to a `TaskRecord`, throwing on any shape violation. */
export declare function assertTaskRecord(value: unknown): TaskRecord;
//# sourceMappingURL=types.d.ts.map