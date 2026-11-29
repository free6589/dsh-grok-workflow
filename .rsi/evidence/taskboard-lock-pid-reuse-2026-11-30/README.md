# Taskboard stale-lock PID reuse

## Finding

The taskboard lock previously stored only a numeric PID. Recovery used `process.kill(pid, 0)` as its liveness test. That test answers whether some process currently owns the number; it does not prove that it is the same process that created the lock. After the original writer exits and its PID is reused, an abandoned lock can be mistaken for a live lock and writers wait until `lockTimeoutMs` expires.

## Reproduction

Regression test: `test/taskboard.spec.ts` — “does not mistake a reused pid for the owner of an abandoned lock”.

The Linux-only test writes a stale lock whose PID is the current test process but whose process-start tick is `0`, representing an earlier process with the same PID. No writer holds the lock.

Before the fix, GitHub Actions run `46285794368` failed this test on Node 22 and Node 24. Both failed with `TaskboardError: taskboard is held by another writer for longer than 40 ms`. The existing SIGKILL crash-recovery and live-owner tests passed.

## Fix

On Linux, new lock files store a JSON owner record with PID, kernel boot ID, and `/proc/<pid>/stat` start-time tick. Recovery still checks that the PID exists, then compares the process birth identity. If the numeric PID now belongs to a different process, the stale lock is removed.

Legacy numeric-PID lock files remain readable. On systems where the Linux process identity cannot be read, the implementation fails closed rather than deleting a lock whose owner cannot be distinguished. Therefore the PID-reuse correction is specifically verified for Linux; other platforms retain the previous PID-only liveness limitation.

The identity is gathered before the exclusive lock file is created, reducing the crash window between creating the lock and writing its owner data. Generated `lib/taskboard/store.js`, source map, and declaration map were rebuilt and committed.

## Verification

Verified code/artifact head: `87e45f8d94235d07548034897322d2cc429e1c90`.

GitHub Actions run `46286956630`:
- Node 22: success
- Node 24: success
- `npm ci`, typecheck, lint, build, `git diff --exit-code -- lib/`, `npm test`, and `npm pack --dry-run`: all passed
- Vitest: 131 test files passed on both Node versions

The red run on the old PID-only implementation was `46285794368` (Node 22 + Node 24 both failed the new regression).

## Not run

- Local tests: `NOT_RUN`; this review environment did not have a local repository clone.
- Non-Linux PID-reuse behavior: not claimed fixed; the current regression and process-birth metadata implementation are Linux-specific.
- Live DSH profile, service restart, merge, tag, and release: `NOT_RUN`.
