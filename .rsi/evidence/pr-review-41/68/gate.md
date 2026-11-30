# PR #68 Gate Record — isolated checkout

Environment: `.tmp/pr-review-41-iso` (gitignored isolated clone of origin), node_modules symlinked from main tree, package.json verified identical to origin/main. Main working tree untouched.

## Commands and results

| Check | Command | Result |
|---|---|---|
| typecheck | `npx tsc -p tsconfig.json --noEmit` | exit 0 (PASS) |
| lint | `npx oxlint src test --ignore-pattern 'src/client/*.js'` | exit 0, 0 errors, 18 pre-existing warnings (PASS) |
| relevant spec (green) | `npx vitest run test/client.spec.ts` on pr68 head | 161/161 passed |
| relevant spec (red) | `npx vitest run test/client.spec.ts` (pr68 spec) on origin/main source | 2 new tests FAILED; 2 composer tests failed (expect pr68 source); total 4 failed / 157 passed |
| baseline | `npx vitest run test/client.spec.ts` on origin/main source+spec | 159/159 passed |
| conflict | `git merge-tree --write-tree origin/main pr68` | exit 0 (CLEAN) |

## Red-green conclusion
The 2 new accessibility tests fail against unfixed main source (red) and pass against the pr68 fix
(green). Baseline (main spec on main source) passes 159/159, so the extra failures in the red run
are caused by pr68's expected source changes, not environment noise.

## Files
- diff.patch (100,518 bytes) — full PR diff
- verdict.md — review verdict
