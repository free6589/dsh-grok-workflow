# PR #49 Verdict — fix(progress): keep external child images across updates

Date: 2026-12-01 (review run pr-review-41)
Reviewer: worker agent (subagent of lead)

## Decision: DO NOT MERGE (conflicts with current main; needs rebase)

## Metadata
- Title: fix(progress): keep external child images across updates
- Author: free6589
- Branch: fix/preserve-progress-images-on-update
- Base: main @ 55ea5e1f (old main)
- Head: cc8017b2 (10 commits)
- Additions: 105 / Deletions: 0 / Files changed: 9
- State at review: OPEN, mergeable CONFLICTING, mergeStateStatus DIRTY

## 1. Diff read
Files changed:
- src/client/index.js, src/client/progress-tab.js, lib/client.js (client fix)
- test/client.spec.ts (regression test: image replay across event rebuilds)
- docs/evidence files: .rsi/ROUND.md, .rsi/evidence/progress-image-replay-2026-11-29/README.md,
  docs/knowledge/HANDOFF.md, docs/knowledge/STATE.md, docs/knowledge/VALIDATION.md

Core change: replay member `agent-image` records when rebuilding progress state so external child
images survive later progress events. Diff saved to `diff.patch` (17,207 bytes).

## 2. CI status
- Node 22: pass (1m38s) — run 46279016324/job/141396708976
- Node 24: pass (1m26s) — run 46279016324/job/141396709322

## 3. Isolated gate (red-green)
Run in the isolated clone `.tmp/pr-review-41-iso` (gitignored), node_modules symlinked from main tree,
package.json verified identical to origin/main. Main tree untouched. See gate.md for the full record.
- typecheck: `npx tsc -p tsconfig.json --noEmit` on #49 head → exit 0 (PASS)
- lint: `npx oxlint src test --ignore-pattern 'src/client/*.js'` → exit 0, 0 errors, 16 warnings (PASS)
- relevant spec (green): `npx vitest run test/client.spec.ts` on #49 head → 160/160 passed
- RED: same spec against #49 base 55ea5e1f (unfixed source) → the image-replay test FAILED (×) at
  line 3021 (`members[0].images` undefined); 159 passed / 1 failed. Green with fix, red without —
  the regression test genuinely guards the fix.
CI also reports Node 22 + Node 24 pass on the PR head (see ci.md).

## 4. Conflict check vs origin/main
- `git merge-tree --write-tree origin/main pr49` → exit 1 (CONFLICT).
- Conflicts on: .rsi/ROUND.md, docs/knowledge/HANDOFF.md, docs/knowledge/STATE.md,
  docs/knowledge/VALIDATION.md (docs/evidence files that current main has advanced).
- Source files (lib/client.js, src/client/index.js, src/client/progress-tab.js, test/client.spec.ts)
  auto-merge without conflict.
- The PR's base (55ea5e1f) is far behind current main (4f40c49e); the docs/evidence conflicts are
  real and require a rebase + conflict resolution before this PR can merge.

## 5. Overlap note vs #68
#49 and #68 both touch lib/client.js and test/client.spec.ts, but in different regions (spec
hunks: #49 at lines ~217/3001-3010 progress-tab area; #68 at ~1371 settings and ~4641/5067
composer). No direct line overlap; would merge if #49 were rebased. #68 is a separate settings-UI
change and is not a duplicate of #49.

## 6. Result
- Not merged (conflicting). PR remains OPEN.
- Action required: rebase #49 onto current main and resolve the docs/evidence conflicts, then it
  can be re-reviewed and merged. CI is green, so the source fix itself is sound.
