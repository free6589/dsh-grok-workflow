# PR #64 Gate Record — isolated checkout

Environment: `.tmp/pr-review-41-iso` (gitignored isolated clone of origin), node_modules symlinked from main tree, package.json verified identical to origin/main. Main working tree untouched.

## Commands and results

| Check | Command | Result |
|---|---|---|
| typecheck | `npx tsc -p tsconfig.json --noEmit` on #64 head b498e8f6 | exit 0 (PASS) |
| lint | `npx oxlint src test --ignore-pattern 'src/client/*.js'` on #64 head | exit 0, 0 errors, 16 warnings (PASS) |
| relevant spec (green) | `npx vitest run test/update-surface.spec.ts` on #64 head | 30/30 passed |
| relevant spec (red) | `npx vitest run test/update-surface.spec.ts` on #64 base d42a9ece (unfixed source) | `serializes concurrent installs...` FAILED (×) at line 482 (`listCalls` expected 1, got 3); 29 passed / 1 failed |
| conflict | `git merge-tree --write-tree origin/main #64` | exit 1 (CONFLICT — all source files) |

## Red-green conclusion
The new regression test `serializes concurrent installs so one request cannot roll back another request`
fails against unfixed base source (red, listCalls=3 because requests are not serialized) and passes
against the #64 fix (green, 30/30). The test genuinely guards the serialization fix.

## Note
#64 was superseded by #77 and closed without merging. This gate record documents that #64's own code
is sound (typecheck/lint/spec green, red-green confirms the fix is guarded), but #64 could not be
merged because (a) it conflicts with current main on all source files (its base predates the
fail-closed `if (!previous.read)` guard), and (b) #77 is strictly more complete (current-main aligned,
has CI, CLEAN). See verdict.md and the #64 vs #77 comparison in the batch summary.

## Files
- diff.patch (57,339 bytes) — full PR diff
- verdict.md — review verdict
