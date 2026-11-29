# Validation records

## 2026-11-29 — Progress image replay regression

- Status: implementation pushed to `fix/preserve-progress-images-on-update`; remote PR CI pending.
- Root cause: the client-side progress view rebuilds its run from a synthetic event list on every update. That list replayed member start/end and other additive facts but omitted existing `agent-image` records; a later update therefore removed prior member images from the folded state.
- Fix: replay each member's existing image references as an `agent-image` event before replaying settlements and the incoming event.
- Regression coverage: `test/client.spec.ts` drives the client event definition with run-start → agent-start → agent-image → agent-end → run-end and asserts that the image references survive both subsequent folds.
- Bundle artifacts: `src/client/progress-tab.js` changed; `src/client/index.js` was reassembled from all nine client fragments; `lib/client.js` was synced to the assembled file. Remote reads confirmed index and lib are byte-identical.
- Local typecheck/lint/test: **NOT_RUN**. The execution environment could not resolve `github.com`, so a local clone and dependency install were unavailable. Do not interpret the new regression test as already executed.
- Remote CI: **PENDING** PR creation / workflow completion.
- Live profile soak: **NOT_RUN**. No running DSH service or profile was touched.
