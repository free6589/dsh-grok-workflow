# PR #64 Verdict — fix(update): serialize concurrent plugin installs

Date: 2026-12-01 (review run pr-review-41)
Reviewer: worker agent (subagent of lead)

## Decision: CLOSE (superseded by #77 — not merged)

## Metadata
- Title: fix(update): serialize concurrent plugin installs
- Author: free6589
- Branch: fix/update-install-concurrency
- Base: main @ d42a9ece (older main)
- Head: b498e8f6 (13 commits)
- Additions: 198 / Deletions: 79 / Files changed: 5
- State at review: OPEN, mergeable CONFLICTING, mergeStateStatus DIRTY

## 1. Diff read
Files changed:
- src/update-surface.ts
- lib/update-surface.js, lib/update-surface.js.map, lib/update-surface.d.ts.map (generated)
- test/update-surface.spec.ts

Same serialized-install transaction as #77, but the diff does NOT include the `if (!previous.read)` fail-closed guard (`update/current` refusal) — its base predates that guard landing on main. Diff saved to `diff.patch` (57,339 bytes).

## 2. CI status
- No checks reported on the 'fix/update-install-concurrency' branch. CI never ran / branch stale.

## 3. Isolated gate (red-green)
Run in the isolated clone `.tmp/pr-review-41-iso` (gitignored), node_modules symlinked from main tree,
package.json verified identical to origin/main. Main tree untouched. See gate.md for the full record.
- typecheck: `npx tsc -p tsconfig.json --noEmit` on #64 head → exit 0 (PASS)
- lint: `npx oxlint src test --ignore-pattern 'src/client/*.js'` → exit 0, 0 errors, 16 warnings (PASS)
- relevant spec (green): `npx vitest run test/update-surface.spec.ts` on #64 head → 30/30 passed
- RED: same spec against #64 base d42a9ece (unfixed source) → the `serializes concurrent installs...`
  test FAILED (×) at line 482 (`listCalls` expected 1, got 3); 29 passed / 1 failed. Green with fix,
  red without — the regression test genuinely guards the fix.
This documents that #64's own code is sound, but #64 was still superseded by #77 (see §5) and was
not merged because it conflicts with current main on all source files.

## 4. Conflict check vs origin/main
- `git merge-tree --write-tree origin/main pr64` → exit 1 (CONFLICT).
- Conflicts on ALL source files: lib/update-surface.d.ts.map, lib/update-surface.js, lib/update-surface.js.map, src/update-surface.ts, test/update-surface.spec.ts.
- This is a real source conflict: current main added the fail-closed guard, which #64's older base does not contain, so the two cannot be auto-merged.

## 5. Duplicate comparison vs #77 (deciding)
#64 is the older, outdated base of the same change. #77 (base 23c2a8bc, current main):
- Has CI pass (Node 22+24); #64 has no CI.
- Is MERGEABLE/CLEAN; #64 is CONFLICTING on all sources.
- Preserves the fail-closed `update/current` guard; #64 lacks it.
- Test logic identical to #64.
#77 is strictly more complete and current-main-aligned. Per task rule "只合更完整者", #77 is merged and #64 is closed as superseded.

## 6. Result
- Comment posted: "Superseded by #77, which was merged (merge commit dc5a86b6). #77 builds the same serialized-install transaction on current main and additionally preserves the fail-closed 'current state unreadable' guard that #64's older base lacks..."
- Closed: `gh pr close 64` → success.
- PR state: CLOSED. Not merged.
