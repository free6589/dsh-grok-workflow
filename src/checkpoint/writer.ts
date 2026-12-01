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

import { createHash, randomBytes } from 'node:crypto'
import { lstat, mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import {
  assertCheckpoint,
  buildCheckpoint,
  canonicalJson,
  CheckpointError,
  CHECKPOINT_LIMITS,
  sealCheckpoint,
  verifyCheckpointIntegrity,
  type CheckpointInput,
  type WorkflowCheckpoint,
} from './schema.js'

/** Result of one successful write. */
export interface CheckpointWriteResult {
  path: string
  /** Byte length of the file that was written. */
  bytes: number
  /** sha-256 of the canonical payload (the stored integrity checksum). */
  checksum: string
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
export function checkpointFileName(runId: string): string {
  const safe = runId.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, CHECKPOINT_LIMITS.idChars)
  const prefix = safe === '' || safe === '.' || safe === '..' ? 'run' : safe
  const digest = createHash('sha256').update(runId, 'utf8').digest('hex').slice(0, 8)
  return `checkpoint-${prefix}-${digest}.json`
}

/**
 * Build, seal, and atomically write one checkpoint.
 *
 * @param filePath - final destination; parent directories are created.
 * @param input - checkpoint input (redacted and bounded by `buildCheckpoint`).
 * @returns the written path, byte size, and payload checksum.
 */
export async function writeCheckpoint(filePath: string, input: CheckpointInput): Promise<CheckpointWriteResult> {
  const sealed = sealCheckpoint(buildCheckpoint(input))
  const file = canonicalJson(sealed)
  const fileBytes = Buffer.byteLength(file, 'utf8')
  if (fileBytes > CHECKPOINT_LIMITS.maxBytes) {
    throw new CheckpointError('too-large', `checkpoint file would be ${fileBytes} bytes, above the ${CHECKPOINT_LIMITS.maxBytes} bound`)
  }
  const dir = dirname(filePath)
  const tmp = join(dir, `.${basename(filePath)}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`)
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
    // Best-effort cleanup: a failing rm must never mask the write error itself.
    await rm(tmp, { force: true }).catch(() => undefined)
    throw new CheckpointError('io', `temporary checkpoint write failed: ${describe(error)}`)
  }
  try {
    await rename(tmp, filePath)
  } catch (error) {
    await rm(tmp, { force: true }).catch(() => undefined)
    throw new CheckpointError('io', `checkpoint rename failed: ${describe(error)}`)
  }
  // Best-effort directory fsync so the rename itself survives a crash; some
  // platforms (and some filesystems) reject opening a directory, which is fine.
  try {
    const dirHandle = await open(dir, 'r')
    try {
      await dirHandle.sync()
    } finally {
      await dirHandle.close()
    }
  } catch {
    // The rename already happened; durability of the rename entry is the OS's
    // call on platforms without directory fsync. Nothing to repair here.
  }
  const integrity = sealed.integrity
  if (integrity === undefined) throw new CheckpointError('invalid', 'sealed checkpoint carries no integrity record')
  return { path: filePath, bytes: fileBytes, checksum: integrity.checksum }
}

/**
 * Read and fully verify one checkpoint file.
 *
 * The size bound is checked on `stat` before any content is read; parsing and
 * schema validation follow, and the stored integrity record must match the
 * recomputed checksum and byte count exactly.
 */
export async function readCheckpoint(filePath: string): Promise<WorkflowCheckpoint> {
  let info
  try {
    info = await stat(filePath)
  } catch (error) {
    throw new CheckpointError('io', `checkpoint stat failed: ${describe(error)}`)
  }
  if (!info.isFile()) throw new CheckpointError('io', `checkpoint path is not a regular file: ${filePath}`)
  if (info.size > CHECKPOINT_LIMITS.maxBytes) {
    throw new CheckpointError('too-large', `checkpoint file is ${info.size} bytes, above the ${CHECKPOINT_LIMITS.maxBytes} bound`)
  }
  let text: string
  try {
    text = await readFile(filePath, 'utf8')
  } catch (error) {
    throw new CheckpointError('io', `checkpoint read failed: ${describe(error)}`)
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    throw new CheckpointError('invalid', `checkpoint is not valid JSON: ${describe(error)}`)
  }
  const checkpoint = assertCheckpoint(parsed)
  const verdict = verifyCheckpointIntegrity(checkpoint)
  if (!verdict.ok) throw new CheckpointError('integrity', verdict.detail ?? 'checkpoint integrity verification failed')
  return checkpoint
}

/* ------------------------------------------------------------------ *
 * Retention (pruning)
 * ------------------------------------------------------------------ */

/**
 * Retention bounds for {@link pruneCheckpoints}.
 *
 * Every default is chosen so that a sweep under normal operation deletes
 * *nothing*: a live run rewrites its file every 30 s, so a file a month old is
 * certainly not a run in flight, and a one-hour floor keeps a sweep away from
 * anything that could still be a write in progress.
 */
export const CHECKPOINT_PRUNE_LIMITS = {
  /**
   * Age at which a checkpoint file is expired, whatever its status. Wider than
   * the resume window in `wiring.ts` on purpose: a file the sweep deletes can
   * never be a resume candidate, so retention must not undercut resume.
   */
  retainMs: { default: 30 * 24 * 60 * 60 * 1000, min: 60_000 },
  /**
   * The resume window the count cap must respect: a checkpoint younger than
   * this may still be replayed by a resume scan, so it is never removed for
   * being one file too many — the cap then only reclaims files the scan can no
   * longer use. The default mirrors `CHECKPOINT_WIRING_LIMITS.resumeAgeMs.default`
   * in `./wiring.ts`, which hands the sweep the value it actually bounds; this
   * module cannot import `./wiring.js` without a dependency cycle, so the
   * number is repeated here on purpose and pinned to the wiring default by test.
   */
  resumeAgeMs: { default: 604_800_000 },
  /**
   * Age floor: a file younger than this is never removed, even when the
   * directory is over {@link maxFiles}. It also bounds how old a leftover
   * `*.tmp` must be before it is treated as abandoned rather than in flight.
   */
  minAgeMs: { default: 60 * 60 * 1000, min: 0 },
  /** Soft cap on retained checkpoint files; beyond it the oldest are removed. */
  maxFiles: { default: 128, min: 1 },
  /** Directory entries one sweep inspects, so a huge directory cannot stall it. */
  maxScanEntries: 4_096,
} as const

export interface CheckpointPruneOptions {
  /** Directory to sweep; nothing outside it is ever touched. */
  dir: string
  /** Clock seam. Defaults to `Date.now`; every age decision is made against it. */
  now?: number
  /** Override {@link CHECKPOINT_PRUNE_LIMITS.retainMs}. */
  retainMs?: number
  /** Override {@link CHECKPOINT_PRUNE_LIMITS.resumeAgeMs}: the window the count cap must respect. */
  resumeAgeMs?: number
  /** Override {@link CHECKPOINT_PRUNE_LIMITS.minAgeMs}. */
  minAgeMs?: number
  /** Override {@link CHECKPOINT_PRUNE_LIMITS.maxFiles}. */
  maxFiles?: number
  /** Override {@link CHECKPOINT_PRUNE_LIMITS.maxScanEntries}. */
  maxScanEntries?: number
  /** Report what would be removed without removing it. */
  dryRun?: boolean
}

export interface CheckpointPruneResult {
  dir: string
  dryRun: boolean
  /** Paths deleted, or that would be deleted when `dryRun` is set. */
  removed: string[]
  /** Regular checkpoint files kept. */
  kept: number
  /** Files the sweep matched but could not remove, with the reason. */
  failed: { path: string, reason: string }[]
  /** `true` when the directory was larger than the scan bound and only part of it was inspected. */
  truncated: boolean
  /** Set only when the directory itself could not be listed. */
  error?: string
}

/**
 * Names this module writes, and therefore the only names a sweep may act on.
 *
 * The temporary form is the writer's own (`.<file>.<pid>.<hex>.tmp`), so a
 * stale one is literally a write that never reached its rename — the definition
 * of an orphan. The checkpoint form matches both today's `<run>-<digest>.json`
 * name and the `<run>.json` name older builds wrote, so upgrading does not leave
 * the previous build's files uncollectable.
 */
const CHECKPOINT_FILE_NAME = /^checkpoint-.+\.json$/
const CHECKPOINT_TEMP_NAME = /^\.checkpoint-.+\.json\.\d+\.[0-9a-f]+\.tmp$/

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
export async function pruneCheckpoints(options: CheckpointPruneOptions): Promise<CheckpointPruneResult> {
  const now = options.now ?? Date.now()
  const retainMs = boundDuration(options.retainMs, CHECKPOINT_PRUNE_LIMITS.retainMs.default, CHECKPOINT_PRUNE_LIMITS.retainMs.min)
  const resumeAgeMs = boundDuration(options.resumeAgeMs, CHECKPOINT_PRUNE_LIMITS.resumeAgeMs.default, 0)
  const minAgeMs = boundDuration(options.minAgeMs, CHECKPOINT_PRUNE_LIMITS.minAgeMs.default, CHECKPOINT_PRUNE_LIMITS.minAgeMs.min)
  const maxFiles = Math.max(CHECKPOINT_PRUNE_LIMITS.maxFiles.min, Math.trunc(options.maxFiles ?? CHECKPOINT_PRUNE_LIMITS.maxFiles.default))
  const maxScanEntries = Math.max(1, Math.trunc(options.maxScanEntries ?? CHECKPOINT_PRUNE_LIMITS.maxScanEntries))
  const result: CheckpointPruneResult = {
    dir: options.dir,
    dryRun: options.dryRun === true,
    removed: [],
    kept: 0,
    failed: [],
    truncated: false,
  }

  let names: string[]
  try {
    names = await readdir(options.dir)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return result
    return { ...result, error: `checkpoint directory is unreadable: ${describe(error)}` }
  }
  if (names.length > maxScanEntries) {
    result.truncated = true
    names = names.slice(0, maxScanEntries)
  }

  const checkpoints: { name: string, path: string, mtimeMs: number }[] = []
  const abandoned: { name: string, path: string, mtimeMs: number }[] = []
  for (const name of names) {
    const kind = checkpointNameKind(name)
    if (kind === undefined) continue
    const path = join(options.dir, name)
    let info
    try {
      // `lstat`: a symlink is never followed, so a link cannot make the sweep
      // unlink something outside the directory, and a directory-shaped entry is
      // not a checkpoint file.
      info = await lstat(path)
    } catch {
      // Vanished between the listing and the stat: nothing left to prune.
      continue
    }
    if (!info.isFile()) continue
    const entry = { name, path, mtimeMs: info.mtimeMs }
    if (kind === 'temporary') abandoned.push(entry)
    else checkpoints.push(entry)
  }

  const remove = async (path: string): Promise<void> => {
    if (result.dryRun) {
      result.removed.push(path)
      return
    }
    try {
      await rm(path, { force: true })
      result.removed.push(path)
    } catch (error) {
      result.failed.push({ path, reason: describe(error) })
    }
  }

  for (const temporary of abandoned) {
    if (now - temporary.mtimeMs < minAgeMs) continue
    await remove(temporary.path)
  }

  // Newest first: the count cap then drops the oldest tail — which is also the
  // part past the resume window, so a capped cut can only ever remove files a
  // resume scan would no longer replay.
  checkpoints.sort((left, right) =>
    right.mtimeMs - left.mtimeMs || (left.name < right.name ? -1 : left.name > right.name ? 1 : 0),
  )
  // The count cap is only meaningful when the sweep saw the whole directory: on a
  // truncated listing the index names an arbitrary subset, so an index-based cut
  // could drop a recent file while keeping an ancient one. Age alone decides then.
  const capApplies = !result.truncated
  for (const [index, entry] of checkpoints.entries()) {
    const ageMs = now - entry.mtimeMs
    if (ageMs < minAgeMs) {
      result.kept += 1
      continue
    }
    // The cap reclaims only files the resume scan can no longer use: inside the
    // resume window the directory count never decides, the resume window does.
    if (ageMs > retainMs || (capApplies && index >= maxFiles && ageMs > resumeAgeMs)) {
      await remove(entry.path)
      continue
    }
    result.kept += 1
  }
  return result
}

type CheckpointNameKind = 'checkpoint' | 'temporary'

/** Classify one directory entry name without touching the filesystem. */
function checkpointNameKind(name: string): CheckpointNameKind | undefined {
  if (CHECKPOINT_FILE_NAME.test(name)) return 'checkpoint'
  if (CHECKPOINT_TEMP_NAME.test(name)) return 'temporary'
  return undefined
}

/** Clamp an optional retention number, falling back to its documented default. */
function boundDuration(value: number | undefined, fallback: number, min: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback
  return Math.max(min, Math.trunc(value))
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
