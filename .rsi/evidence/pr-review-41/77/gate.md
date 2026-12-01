# PR #77 Gate Record — isolated checkout

Environment: `.tmp/pr-review-41-iso` (gitignored isolated clone of origin), node_modules symlinked from main tree, package.json verified identical to origin/main. Main working tree untouched.

## Commands and results

| Check | Command | Result |
|---|---|---|
| typecheck | `npx tsc -p tsconfig.json --noEmit` | exit 0 (PASS) |
| lint | `npx oxlint src test --ignore-pattern 'src/client/*.js'` | exit 0, 0 errors, 18 pre-existing warnings (PASS) |
| relevant spec (green) | `npx vitest run test/update-surface.spec.ts` on pr77 head | 31/31 passed |
| relevant spec (red) | `npx vitest run test/update-surface.spec.ts` on origin/main source | new test `serializes concurrent installs...` FAILED (×); rest passed |
| conflict | `git merge-tree --write-tree origin/main pr77` | exit 0 (CLEAN) |

## Red-green conclusion
The new regression test `serializes concurrent installs so one request cannot roll back another request`
fails against unfixed main source (red) and passes against the pr77 fix (green). The test genuinely
guards the serialization fix.

## Files
- diff.patch (59,785 bytes) — full PR diff
- verdict.md — review verdict
