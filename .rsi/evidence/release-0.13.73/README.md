# v0.13.73 release evidence

Start point: `origin/main` = `cf293643` (PR #84 already merged as `e807291b`).
Release content, both user-visible: a rejected plan now names the field that
broke, and the lint gate is back to zero warnings.

## Files in this directory

| File | What it records |
| --- | --- |
| `ci-run1-baseline.txt` | `npm run ci` on the untouched `origin/main` tree before any release edit |
| `ci-run2-release-commit.txt` | `npm run ci` on the release tree (version bump + rebuilt `lib/`), before the tag |
| `pr-84-review.md` | the PR #84 verdict this release builds on |

Both CI runs were invoked as `timeout 900 npm run ci > <file> 2>&1; echo "EXIT=$?"`.
A full gate takes ~160s here, so the two-minute bound used for ordinary commands
would have killed it mid-run (it did once, `EXIT=124`, before the bound was
raised); the timeout is still bounded, and the runs were backgrounded so nothing
stalled.

## Results

- run 1 (baseline, `cf293643`): `EXIT=0`, 135 files / 2356 tests passed.
- run 2 (release tree): `EXIT=0`, 135 files / 2356 tests passed.

## Version bump

`package.json`, `package-lock.json`, `README.md`, `README.zh-CN.md`,
`docs/LOCAL-TESTING.md`, `src/client/preamble.js` — all `0.13.73`.

`src/client/index.js` and `lib/client.js` are generated from the nine
`src/client/*.js` fragments, and `scripts/assemble-client.mjs` refuses to write
unless the fragments reproduce `index.js` byte for byte. The version constants
were therefore bumped in `preamble.js` **and** `index.js`, then `npm run build`
re-assembled the bundle and copied it into `lib/` — the build fails loudly if the
two ever drift.

## Branch cleanup

`fix/plan-diag-2026-12-01` was already deleted on the remote during the PR #84
review pass; `git ls-remote --heads origin fix/plan-diag-2026-12-01` returns no
lines.

## Red lines

No force-push, no shared-history rewrite, no already-published tag moved, no
`npm publish`, no live-profile change, no `dsh plugin add`. The live upgrade is
the lead's job.
