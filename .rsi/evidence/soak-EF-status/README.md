# Soak E+F — `/grok status` path leak, and `/grok` on a page with no session

Block: `fix/soak-EF-status`, base `origin/main` = `a168e3c0`.
Owner: `fix-soak-EF` (one branch, one task). Refs #86.

## E — `/grok status` printed this machine's absolute path (`CONFIRMED`, source)

`src/command.ts` `grokStatusText` ended the checkpoint line with the resolved
absolute path (`(${latest.path})`), e.g.
`/home/<account>/.dsh/checkpoints/grok-workflow/checkpoint-<run>-<digest>.json`.
That answer is read at the keyboard and pasted into reports, so it handed out the
account name and the directory layout.

Fix: `displayCheckpointPath()` — a path under `$HOME` collapses to `~/…`; a path
outside home keeps only its file name behind an ellipsis (`…/<name>.json`); an
already-relative path is returned unchanged. The answer still names the file and
still says the run is resumable.

## F — `/grok` on the landing page (no session) answered with nothing usable (`CONFIRMED`, source)

Two separate silences, both in the handler:

1. `/grok on` (or `off`) with no session fell through to `setMode(undefined, …)`,
   which answers `Grok workflow toggle not changed: the session cannot persist
   plugin records.` — a reason the reader cannot act on, on a page where there is
   no session to act on yet.
2. `/grok status` with no session called `readLatestCheckpointSync()` with no
   run id and no session id, which **scans the global checkpoint directory** and
   answers with the newest checkpoint of *any* session (and, before E, its path).

Fix: both paths now answer plainly, and the status path no longer reads another
session's checkpoint at all:

- `/grok on|off` → `Grok workflow toggle not changed: no session exists yet, so
  there is nothing to hold the switch. Send a message first, then /grok on.`
  (the direction it was asked for is named).
- `/grok status` → `Grok workflow status: no session yet. The toggle and the run
  history belong to a session, so there is nothing to report — send a message
  first, then /grok status again.`

A malformed argument still answers with `GROK_USAGE_TEXT`, session or not: the
grammar refusal is the more useful answer and does not depend on a session.

## Files

- `src/command.ts` — the whole change (helper + two receipts).
- `test/command.spec.ts`, `test/status-concurrency.spec.ts` — new cases.
- `CHANGELOG.md` — `[Unreleased]`, both languages.
- `lib/command.*` — rebuilt, `verify:lib` byte-identical.

`src/mode.ts` is untouched: its `the session cannot persist plugin records`
reason still belongs to the case where a session exists but refuses the write.

## Gate (this machine, Node v26.8.1, `TMPDIR=$PWD/.tmp`)

| check | command | result | transcript |
| --- | --- | --- | --- |
| red before the fix | `npx vitest run test/command.spec.ts test/status-concurrency.spec.ts` (fix stashed) | **8 failed / 29 passed**, exit 1 | `specs-red-before-fix.txt` |
| green after | same command | **37 passed (2 files)**, exit 0 | `specs-green-after-fix.txt` |
| typecheck | `npx tsc -p tsconfig.json --noEmit` | `TSC_EXIT=0` | `typecheck.txt` |
| lint | `npx oxlint src test --ignore-pattern 'src/client/*.js'` | 0 warnings, 0 errors, exit 0 | `lint.txt` |
| full suite | `npx vitest run` | **135 files / 2382 tests passed**, exit 0 | `vitest-full.txt` |
| committed build | `node scripts/verify-lib.mjs` | `lib/ at a168e3c0 is the build of src/ at a168e3c0 (357 files, byte-identical)` | `verify-lib.txt` |

## Not run / boundary

- **GUI soak on the landing page: `NOT_RUN`.** The handler-side receipt is proven
  by unit tests against the real handler; whether the web composer reaches this
  handler at all on a blank session is DSH-client behaviour this bundle does not
  own. If the line is dropped before the handler, the receipt cannot help and the
  fix belongs in the core client — that is stated here rather than claimed fixed.
- Full `npm run ci` as one command: `NOT_RUN` by design (`AGENTS.md` §12 — the
  same five checks were run individually above; remote CI runs the full gate).
- Live profile `~/.dsh` and the running instance: **not touched**.
