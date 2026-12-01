/**
 * Atomic checkpoint writer and reader.
 *
 * Durability contract (pinned by `test/checkpoint-schema.spec.ts`):
 *
 * 1. **Atomic.** The payload is written to a hidden `*.tmp` file in the target
 *    directory (same filesystem, so `rename` is atomic on POSIX and Windows),
 *    fsynced, and only then renamed over the final path. A reader therefore
 *    never observes a half-written checkpoint, and a failed write leaves the
 *    previous checkpoint intact. On any failure the temporary file is removed.
 * 2. **Checksummed.** The integrity record is computed by
 *    {@link sealCheckpoint} over the canonical JSON of the payload (sorted
 *    keys, no `undefined` fields); the reader recomputes it and refuses a
 *    file whose bytes no longer match.
 * 3. **Bounded IO.** The writer refuses a payload above
 *    `CHECKPOINT_LIMITS.maxBytes` before touching the disk; the reader stats
 *    the file first and refuses to parse anything larger, so a hostile or
 *    corrupted file cannot blow up memory.
 * 4. **No secrets.** The schema build step (`buildCheckpoint`) redacts every
 *    free-text field through `src/redact.ts` before anything reaches disk.
 * 5. **Bounded retention.** {@link pruneCheckpoints} reclaims disk from files
 *    that are provably dead — a checkpoint past the retention window, a
 *    temporary file a crashed write left behind — and from nothing else. The
 *    count cap can additionally drop the oldest files when the directory is
 *    over it, but only past the resume window: a checkpoint a resume scan
 *    could still replay is never removed for being one file too many. Neither
 *    rule touches a recent file, so a sweep cannot race a live writer, and
 *    neither touches an entry whose name the writer did not produce.
 *
 * Callers supply the file path and all data (including timestamps), so the
 * writer itself injects no clock or randomness into the file content — two
 * writes of the same checkpoint are byte-identical, which is what makes the
 * checksum reproducible offline.
 *
 * Integration points: the run lifecycle (`src/run.ts`, `src/team-engine.ts`)
 * owns the data this module persists — run identity and watchdog state from
 * the engine started through `ctx.workflowEngine.start`, per-task progress
 * from the engine's `agent()` bookkeeping, git state from the caller. This
 * module only performs schema-safe, atomic file IO and never calls the engine.
 */
import { type CheckpointInput, type WorkflowCheckpoint } from './schema.js';
/** Result of one successful write. */
export interface CheckpointWriteResult {
    path: string;
    /** Byte length of the file that was written. */
    bytes: number;
    /** sha-256 of the canonical payload (the stored integrity checksum). */
    checksum: string;
}
/**
 * Sanitize a run id into a filename-safe segment, plus a short hash of the raw id.
 *
 * Sanitizing alone is not injective: `run x/y` and `run x_y` both become
 * `run_x_y`, and any two ids longer than {@link CHECKPOINT_LIMITS.idChars} that
 * share a prefix collapse into one name — so two live runs could silently
 * overwrite each other's checkpoint. The 8-hex-character digest of the *unmodified*
 * id keeps the readable prefix for a human and makes the collision a thing that
 * cannot happen silently, while staying far under the platform limit on a file
 * name.
 */
export declare function checkpointFileName(runId: string): string;
/**
 * Build, seal, and atomically write one checkpoint.
 *
 * @param filePath - final destination; parent directories are created.
 * @param input - checkpoint input (redacted and bounded by `buildCheckpoint`).
 * @returns the written path, byte size, and payload checksum.
 */
export declare function writeCheckpoint(filePath: string, input: CheckpointInput): Promise<CheckpointWriteResult>;
/**
 * Read and fully verify one checkpoint file.
 *
 * The size bound is checked on `stat` before any content is read; parsing and
 * schema validation follow, and the stored integrity record must match the
 * recomputed checksum and byte count exactly.
 */
export declare function readCheckpoint(filePath: string): Promise<WorkflowCheckpoint>;
/**
 * Retention bounds for {@link pruneCheckpoints}.
 *
 * Every default is chosen so that a sweep under normal operation deletes
 * *nothing*: a live run rewrites its file every 30 s, so a file a month old is
 * certainly not a run in flight, and a one-hour floor keeps a sweep away from
 * anything that could still be a write in progress.
 */
export declare const CHECKPOINT_PRUNE_LIMITS: {
    /**
     * Age at which a checkpoint file is expired, whatever its status. Wider than
     * the resume window in `wiring.ts` on purpose: a file the sweep deletes can
     * never be a resume candidate, so retention must not undercut resume.
     */
    readonly retainMs: {
        readonly default: number;
        readonly min: 60000;
    };
    /**
     * The resume window the count cap must respect: a checkpoint younger than
     * this may still be replayed by a resume scan, so it is never removed for
     * being one file too many — the cap then only reclaims files the scan can no
     * longer use. The default mirrors `CHECKPOINT_WIRING_LIMITS.resumeAgeMs.default`
     * in `./wiring.ts`, which hands the sweep the value it actually bounds; this
     * module cannot import `./wiring.js` without a dependency cycle, so the
     * number is repeated here on purpose and pinned to the wiring default by test.
     */
    readonly resumeAgeMs: {
        readonly default: 604800000;
    };
    /**
     * Age floor: a file younger than this is never removed, even when the
     * directory is over {@link maxFiles}. It also bounds how old a leftover
     * `*.tmp` must be before it is treated as abandoned rather than in flight.
     */
    readonly minAgeMs: {
        readonly default: number;
        readonly min: 0;
    };
    /** Soft cap on retained checkpoint files; beyond it the oldest are removed. */
    readonly maxFiles: {
        readonly default: 128;
        readonly min: 1;
    };
    /** Directory entries one sweep inspects, so a huge directory cannot stall it. */
    readonly maxScanEntries: 4096;
};
export interface CheckpointPruneOptions {
    /** Directory to sweep; nothing outside it is ever touched. */
    dir: string;
    /** Clock seam. Defaults to `Date.now`; every age decision is made against it. */
    now?: number;
    /** Override {@link CHECKPOINT_PRUNE_LIMITS.retainMs}. */
    retainMs?: number;
    /** Override {@link CHECKPOINT_PRUNE_LIMITS.resumeAgeMs}: the window the count cap must respect. */
    resumeAgeMs?: number;
    /** Override {@link CHECKPOINT_PRUNE_LIMITS.minAgeMs}. */
    minAgeMs?: number;
    /** Override {@link CHECKPOINT_PRUNE_LIMITS.maxFiles}. */
    maxFiles?: number;
    /** Override {@link CHECKPOINT_PRUNE_LIMITS.maxScanEntries}. */
    maxScanEntries?: number;
    /** Report what would be removed without removing it. */
    dryRun?: boolean;
}
export interface CheckpointPruneResult {
    dir: string;
    dryRun: boolean;
    /** Paths deleted, or that would be deleted when `dryRun` is set. */
    removed: string[];
    /** Regular checkpoint files kept. */
    kept: number;
    /** Files the sweep matched but could not remove, with the reason. */
    failed: {
        path: string;
        reason: string;
    }[];
    /** `true` when the directory was larger than the scan bound and only part of it was inspected. */
    truncated: boolean;
    /** Set only when the directory itself could not be listed. */
    error?: string;
}
/**
 * Reclaim disk from checkpoint files that are provably dead.
 *
 * Conservative by construction, in four ways:
 *
 * 1. **Only the writer's own names.** A name that is not a checkpoint file or the
 *    writer's temporary file is never even considered — not "kept because it is
 *    young", but never inspected as a candidate. A symlink, a directory or any
 *    other entry is skipped for the same reason (`lstat`, never `stat`).
 * 2. **Two floors, one window.** Nothing younger than `minAgeMs` is removed
 *    whatever the reason, so a sweep cannot race a live writer or empty a burst
 *    of fresh runs. The count cap is soft three times over: it yields to that
 *    age floor, it only drops files that are already past the resume window
 *    (`resumeAgeMs` — a checkpoint the scan could still replay is never
 *    deleted for being one file too many), and it does not apply at all when
 *    the directory was larger than the scan bound and the sweep therefore
 *    never saw the whole picture.
 * 3. **Age is the file's own mtime**, not a timestamp inside the payload: the
 *    writer rewrites the file every interval, so mtime is the last moment the
 *    run was known alive. A payload clock can be fake; a file's mtime cannot be
 *    pushed around by a test seam and then outlive it.
 * 4. **Never throws.** A housekeeping pass must not be able to break a run, so a
 *    per-file failure is reported in `failed` and the sweep continues; an
 *    unreadable directory is reported in `error`; a missing directory is simply
 *    "nothing to prune".
 *
 * @param options - directory, clock seam, bounds, and dry-run switch.
 * @returns what was (or would be) removed, and why nothing else was.
 */
export declare function pruneCheckpoints(options: CheckpointPruneOptions): Promise<CheckpointPruneResult>;
//# sourceMappingURL=writer.d.ts.map