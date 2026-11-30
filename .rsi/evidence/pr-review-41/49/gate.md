# PR #49 Gate Record — isolated checkout

Environment: `.tmp/pr-review-41-iso` (gitignored isolated clone of origin), node_modules symlinked from main tree, package.json verified identical to origin/main. Main working tree untouched.

## Commands and results

| Check | Command | Result |
|---|---|---|
| typecheck | `npx tsc -p tsconfig.json --noEmit` on #49 head cc8017b2 | exit 0 (PASS) |
| lint | `npx oxlint src test --ignore-pattern 'src/client/*.js'` on #49 head | exit 0, 0 errors, 16 warnings (PASS) |
| relevant spec (green) | `npx vitest run test/client.spec.ts` on #49 head | 160/160 passed |
| relevant spec (red) | `npx vitest run test/client.spec.ts` on #49 base 55ea5e1f (unfixed source) | image-replay test FAILED (×) at line 3021 (`members[0].images` undefined); 159 passed / 1 failed |
| conflict | `git merge-tree --write-tree origin/main #49` | exit 1 (CONFLICT — docs/evidence files: .rsi/ROUND.md, HANDOFF.md, STATE.md, VALIDATION.md) |

## Red-green conclusion
The new regression test for external-child-image replay across progress event rebuilds fails against
unfixed base source (red, `members[0].images` is undefined because the fix is absent) and passes
against the #49 fix (green, 160/160). The test genuinely guards the fix.

## Note on current main re-check (2026-12-01)
Re-ran `git merge-tree --write-tree origin/main 30490ef4 origin/fix/preserve-progress-images-on-update`
against the true current origin/main (30490ef4): still CONFLICT on `.rsi/ROUND.md` (stage 1/2
multi-stage), while all source files (src/client/*.js, lib/client.js, test/client.spec.ts) auto-merge
without conflict. The DO-NOT-MERGE verdict (needs rebase) holds against current main.

## Files
- diff.patch (17,207 bytes) — full PR diff
- verdict.md — review verdict
