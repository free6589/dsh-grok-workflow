# task-display-35 evidence

- `shape-3width.txt`: bundle-level check — 3 planned tasks render as 3 cards at once
  (t1/t2/t3, including unstarted t3), zero `sub` nodes, edges task→sum only,
  layout at 390/768/1440 widths.
- `spec-result.txt`: `vitest run test/client.spec.ts test/progress-panel-model.spec.ts
  test/progress-tab.spec.ts` → 273 passed.
- Full `npm test`: 2212/2214 passed; only 2 failures are the contract-freeze pins
  (`test/contract-freeze.spec.ts` FROZEN_EVENTS + `test/session-poison-events.spec.ts`
  NINE), both asserting the old 9-item whitelist. Awaiting lead sign-off to extend
  to 10 with plan-announce.

- `freeze-signoff.txt`: sign-off 后冻结同步——`test/contract-freeze.spec.ts` +
  `test/session-poison-events.spec.ts` → 20 passed；全量 `npm test` → 125 文件 / 2214 通过。
