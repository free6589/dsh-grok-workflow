# PR Group A Review Summary — pr-review-41

Date: 2026-12-01
Scope: #49, #64, #77, #68. Baseline origin/main 4f40c49e. #51/#56/#57 skipped (out of scope).

## Outcome table

| PR | Title | CI | Conflict vs main | Gate (red-green) | Decision | Final state |
|----|-------|----|------------------|------------------|----------|-------------|
| #49 | fix(progress): keep external child images across updates | Node22+24 pass | CONFLICT (docs/evidence files) | typecheck/lint/spec green; red-green confirmed (image-replay red on base) | DO NOT MERGE — needs rebase | OPEN |
| #64 | fix(update): serialize concurrent plugin installs | no checks (stale) | CONFLICT (all source files) | typecheck/lint/spec green; red-green confirmed (serialize red on base) | CLOSE — superseded | CLOSED |
| #77 | fix(update): serialize concurrent installs | Node22+24 pass | CLEAN | typecheck/lint/spec green; red-green confirmed | MERGE | MERGED (dc5a86b6) |
| #68 | fix(ui): improve settings accessibility and theme consistency | Node22+24 pass | CLEAN | typecheck/lint/spec green; red-green confirmed | MERGE | MERGED (f0a1180c) |

## #64 vs #77 duplicate comparison (deciding)
Both titled "serialize concurrent installs", both touch the same 5 files (src/update-surface.ts,
lib/update-surface.{js,js.map,d.ts.map}, test/update-surface.spec.ts). Differences:
- #77 base = 23c2a8bc (current main), #64 base = d42a9ece (older main).
- #77 preserves the current-main fail-closed guard `if (!previous.read)` → `update/current` refusal
  inside the lock; #64's diff lacks it because its base predates the guard.
- #77 CI pass (Node 22+24); #64 has no CI.
- #77 MERGEABLE/CLEAN; #64 CONFLICTING on all sources.
- Test logic identical.
Decision: merge #77 (more complete, current-main aligned); close #64 as superseded. Per task rule
"只合更完整者".

## Actions taken
- #77 merged (`gh pr merge 77 --merge --delete-branch`), merge commit dc5a86b6, branch deleted.
- #68 merged (`gh pr merge 68 --merge --delete-branch`), merge commit f0a1180c, branch deleted.
- #64 closed as superseded (comment + `gh pr close 64`).
- #49 left OPEN with a "needs rebase" verdict (conflicting docs/evidence files; CI green).

## Evidence
Each PR has a directory under `.rsi/evidence/pr-review-41/<PR>/` with diff.patch, verdict.md,
gate.md, ci.md (where CI results exist), and conflict records. All four PRs have full isolated gate
records (typecheck + lint + relevant spec green + red-green on unfixed source):
- #49: typecheck 0, lint 0/16w, client.spec 160/160 green; red = image-replay test fails on base.
- #64: typecheck 0, lint 0/16w, update-surface.spec 30/30 green; red = serializes-concurrent test fails on base.
- #77: typecheck 0, lint 0/18w, update-surface.spec 31/31 green; red = serializes-concurrent test fails on unfixed main.
- #68: typecheck 0, lint 0/18w, client.spec 161/161 green; red = 2 accessibility tests fail on unfixed main; baseline main+main 159/159.
Main working tree source was not modified; only evidence files were added. Isolated gate ran in
`.tmp/pr-review-41-iso` (gitignored), main tree untouched.

## Remaining
origin/main is now f0a1180c (contains #77 + #68). #49 needs a rebase by a future round before it
can merge.
