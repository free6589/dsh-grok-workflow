# PR #67 判定书 — perf(progress): index browser fold lookups

- **Branch**: `perf/progress-fold-indexing-2026-12-01` → `main`
- **Head**: `ca649d2553b85f0e7a91d4ee4ad9643b27fb41c1`
- **Type**: performance (9 files, +110, -25)

## Diff review

Browser progress fold (`src/client/progress-tab.js`, mirrored in `src/client/index.js`
and `lib/client.js`) replaces linear array `find`/`some` scans with a `memberBySeq` Map
and a `violationChildIds` Set. Three lookup sites switch to Map/Set; the final
settlement reconciliation iterates the settlements Map (equivalent to the old
member-array scan because the map is keyed by the same seq). The typed fold already
used a Map; this brings the browser mirror structurally closer. Adds a 512-member
event-by-event regression test in `test/client.spec.ts`. Memory docs (DECISIONS,
HANDOFF, RESEARCH, STATE, VALIDATION) updated honestly — no 2x speedup claimed, no 50%
code-size reduction claimed, local NOT_RUN stated.

## CI

- Node 22: pass (`46458926342/job/141989467505`)
- Node 24: pass (`46458926342/job/141989468220`)
- CI head SHA `ca649d2553b85f0e7a91d4ee4ad9643b27fb41c1` == PR head. Confirmed via `gh run view`.

## Conflict check

- `git merge-tree --write-tree origin/main origin/perf/progress-fold-indexing-2026-12-01` → MERGEABLE (clean).
- Merged into isolated worktree (combined with #66/#70/#69): clean, no conflict. Auto-merged with #69's
  edits to the same files (different regions).

## Bundle consistency

- `src/client/index.js` == `lib/client.js` byte-identical at PR head (md5 match).
- `verify:lib` on the combined merge: PASS, lib/ byte-identical to src/ build (357 files).

## Local gate (post-combined-merge, isolated worktree)

- typecheck: PASS (exit 0)
- lint: PASS, 0 errors / 20 pre-existing warnings
- `test/client.spec.ts` + `test/panel-links.spec.ts`: PASS, 179 tests (includes the new 512-member test)

## Verdict

**MERGE** — sound, contained optimization; behavior preserved (display order, public
data shape, idempotency). CI green on head, merges clean, bundle consistent. No blocker.

## Steps for merge

1. `gh pr ready 67` (draft → ready).
2. `gh pr merge 67 --merge` (must happen before #70).

## Red/green for the gate (attempt-2 verification)

- **RED (pre-#67, i.e. #66 merge `3d7fc95a`)**: `src/client/index.js` contains
  `memberBySeq` **0** times, `violationChildIds` **0** times (linear `find`/`some` scans).
- **GREEN (#67 head, merged `aa6ff6c4`)**: `memberBySeq` appears **6** times,
  `violationChildIds` **3** times (Map/Set indexes in use). The 512-member
  event-by-event regression test passes (included in the 179-test green gate).
