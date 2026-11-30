# PR #70 判定书 — perf(progress): apply live events incrementally

- **Branch**: `perf/progress-incremental-reducer-2026-12-01` → **`perf/progress-fold-indexing-2026-12-01`** (stacked on #67)
- **Head**: `44eecaa8bdd4f7d7dae965833c051a9a13a0135b`
- **Type**: performance (6 files, +647, -297)

## Diff review

Replaces the live `update` handler's synthetic history reconstruction +
`foldProgressEvents()` full replay with a per-event reducer `updateProgressState(state,
event)`. Each event type has its own branch: run-start, agent-start/end, agent-image,
violation, guardian-start/finding/end, plan-announce, summary-final/rejected, run-end.

Semantics preserved and verified against the batch fold:
- **Idempotency**: repeated agent-start (same seq), repeated run-end, repeated
  summary-final, repeated summary-rejected, repeated guardian-end all return the same
  state object (no spurious snapshot).
- **First-wins** for summary-final and summary-rejected — matches fold (`if
  (draft.summaryFinalDraft === undefined)` / `if (draft.summaryRejected === undefined)`).
- **Last-wins** for plan-announce — matches fold ("Last valid declaration wins").
- **Out-of-order settlement**: agent-end before agent-start stores the outcome in a
  `settlements` Map; a later agent-start picks it up. Matches fold reconciliation.
- **Copy-on-write**: members array, member object, memberBySeq Map, settlements Map,
  violationChildIds Set, violations array are all cloned before mutation, so snapshots
  already published by the builder are not retroactively rewritten. Documented in the
  D-187 revision note.
- **Snapshot signature**: `PROGRESS_DATA_REVISIONS` WeakMap carries a private revision
  per progress node data; `progressDataSignature` returns it O(1) instead of
  JSON.stringify. Generic Builder data keeps the JSON fallback.

New tests in `test/client.spec.ts`:
- **Parity test**: feeds 24 events one at a time; at every step compares the public
  fields of the incremental state against `progress.fold(batch)` — covers out-of-order
  settlement, duplicates, guardian, plan, violation, image, summary-final/rejected,
  run-end. Asserts internal indexes (`memberBySeq`, `settlements`, `violationChildIds`)
  are not exposed in node data.
- **Source guard**: asserts the live update handler slice between
  `const progressEventDefinition =` and `buildViewNode:` contains no `foldProgressEvents`
  and no `const records =`.

## CI

- Node 22: pass (`46464962762/job/142011018773`)
- Node 24: pass (`46464962762/job/142011019654`)
- CI head SHA `44eecaa8bdd4f7d7dae965833c051a9a13a0135b` == PR head. Confirmed via `gh run view`.

## Red/green for the source guard

- **RED (pre-#70, i.e. #67 branch)**: `src/client/index.js` on `perf/progress-fold-indexing-2026-12-01`
  contains `foldProgressEvents` 4 times, including inside the old update handler
  (reconstructs `const records =` and calls `foldProgressEvents(records)`). The new
  source-pin test would fail on this code.
- **GREEN (#70 head)**: `foldProgressEvents` appears only at its definition
  (`src/client/index.js:3116`) and the exported `fold` (`:8829`); the live update
  handler slice contains neither `foldProgressEvents` nor `const records =`. Test passes.

## Conflict check

- `git merge-tree --write-tree origin/perf/progress-fold-indexing-2026-12-01 origin/perf/progress-incremental-reducer-2026-12-01` → MERGEABLE (clean, against stated base).
- `git merge-tree --write-tree origin/main origin/perf/progress-incremental-reducer-2026-12-01` → MERGEABLE (clean, against main directly).
- Merged into isolated worktree after #67 (in order #66→#67→#70→#69): clean, no conflict.

## Bundle consistency

- `src/client/index.js` == `lib/client.js` byte-identical at PR head (md5 match).
- `verify:lib` on the combined merge: PASS, lib/ byte-identical to src/ build.

## Local gate (post-combined-merge, isolated worktree)

- typecheck: PASS (exit 0)
- lint: PASS, 0 errors / 20 pre-existing warnings
- `test/client.spec.ts` + `test/panel-links.spec.ts`: PASS, 179 tests (includes the parity + source-guard tests)

## Verdict

**MERGE** — the largest and most consequential change, but sound. Parity vs the batch
fold is proven event-by-event; copy-on-write protects published snapshots; the source
guard prevents full-replay regression. CI green on head; merges clean against both its
stated base and main directly. Honest about no benchmark / no 50% claim.

**Required sequencing**: this PR is stacked on #67. Merge #67 to main first, then
retarget this PR's base to `main` (`gh pr edit 70 --base main`), then merge #70.

## Steps for merge

1. `gh pr ready 70` (draft → ready).
2. After #67 merges: `gh pr edit 70 --base main` (retarget to main).
3. `gh pr merge 70 --merge`.
