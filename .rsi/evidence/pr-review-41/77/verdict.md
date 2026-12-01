# PR #77 Verdict — fix(update): serialize concurrent installs

Date: 2026-12-01 (review run pr-review-41)
Reviewer: worker agent (subagent of lead)

## Decision: MERGE (merged)

## Metadata
- Title: fix(update): serialize concurrent installs
- Author: free6589
- Branch: fix/update-install-concurrency-main
- Base: main @ 23c2a8bc (current main at review time: 4f40c49e)
- Head: a7acfe6a (6 commits)
- Additions: 215 / Deletions: 95 / Files changed: 5
- State at review: OPEN, mergeable MERGEABLE, mergeStateStatus CLEAN

## 1. Diff read
Files changed:
- src/update-surface.ts (source fix)
- lib/update-surface.js, lib/update-surface.js.map, lib/update-surface.d.ts.map (generated)
- test/update-surface.spec.ts (regression test)

Core change: wraps the read → install → read-back → rollback transaction in `withUpdateInstallLock` (a per-manager-instance WeakMap lock) so concurrent POST install requests are serialized. Preserves the current-main fail-closed guard (`if (!previous.read)` → `update/current` refusal) inside the lock. Diff saved to `diff.patch` (59,785 bytes).

## 2. CI status
- Node 22: pass (1m43s) — run 46467457765/job/142019922051
- Node 24: pass (1m11s) — run 46467457765/job/142019921438

## 3. Isolated gate (red-green)
Environment: isolated clone `.tmp/pr-review-41-iso` (gitignored), node_modules symlinked from main tree, package.json verified identical to origin/main. Main tree untouched.

- typecheck: `npx tsc -p tsconfig.json --noEmit` → exit 0 (PASS)
- lint: `npx oxlint src test --ignore-pattern 'src/client/*.js'` → exit 0, 0 errors, 18 pre-existing warnings (PASS)
- relevant spec: `npx vitest run test/update-surface.spec.ts` on pr77 head → 31/31 passed (PASS)
- RED: same spec against origin/main (unfixed) source → the new test `serializes concurrent installs so one request cannot roll back another request` FAILED (×). All other tests passed.
- GREEN: same spec against pr77 (fixed) source → 31/31 passed.
- Confirms the new regression test genuinely guards the fix (red without fix, green with fix).

## 4. Conflict check vs origin/main
- `git merge-tree --write-tree origin/main pr77` → exit 0 (CLEAN, no conflicts). Verified mergeable against current origin/main 4f40c49e.

## 5. Duplicate comparison vs #64
Both #64 and #77 share the same title "serialize concurrent installs" and touch the same 5 files.
- #77 (base 23c2a8bc, current main) preserves the fail-closed `if (!previous.read)` guard that current main requires; #64 (base d42a9ece, older main) does NOT contain that guard in its diff because its base predates the guard.
- #77 has CI pass (Node 22+24); #64 has NO CI results.
- #77 is MERGEABLE/CLEAN; #64 is CONFLICTING on all source files.
- Test logic is identical between the two; the source difference is the fail-closed guard.
Conclusion: #77 is strictly more complete and current-main-aligned. Chosen to merge; #64 closed as superseded (see #64 verdict).

## 6. Result
- Merged: `gh pr merge 77 --merge --delete-branch` → success.
- Merge commit: dc5a86b6.
- PR state: MERGED.
- Branch deleted by --delete-branch.
