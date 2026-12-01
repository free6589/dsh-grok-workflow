# Plan-rejection diagnostics and a clean lint run

CONFIRMED - every command below was run in this checkout at HEAD 8d0cc58e, with
the tree dirty only by the changes described here.

## BUG 1: a rejected planned task names the field

`src/script-parts/plan-norm.ts` is guest source (a String.raw fragment that
`src/script-parts/assemble.ts` concatenates into `WORKFLOW_SCRIPT`), so the fix
is in the fragment text and every assertion runs the assembled script.

What changed:

- A module-level `taskRejection` (same shape as `planRejection`), plus
  `rejectTask(cause)`, `taskText(value, max, field, required)` and
  `taskRejectionText()`.
- `normalizeTask` records a field-specific cause on every refusal: not an
  object; title / objective / expectedOutput missing-or-not-a-string, empty, or
  over the bound; context not a string or over the bound; acceptanceCriteria not
  a list, empty, over the item bound, an item that is not a string, an item over
  the character bound, an exact duplicate, or a duplicate after `criterionKey`;
  constraints not a list, over the item bound, an item that is not a string, or
  an item over the character bound; id not a string, over the bound, or invalid
  characters; originGoalId not a string or over the bound; dependsOn not a
  list, over the item bound, an item that is not a string, an empty item, or an
  item over the bound.
- `boundedTextList` and `normalizeDependsOn` take an optional `field` argument
  and record the cause through `noteCause`. The replan leg
  (`src/script-parts/replan.ts` lines 139, 176, 182, 198) calls both without a
  field and keeps the old silent-null behaviour.
- The wave call site composes `wave W task N: <cause>`; the flat call site
  composes `task N: <cause>`. Both strings reach `report.plan.error` unchanged
  through the existing `planRejection` plumbing in `src/script-parts/main.ts`
  (lines 579, 639-640, which were not edited).
- `normalizePlan` resets the cause at its top and `normalizeTask` resets it
  before its first check, so a resubmitted plan cannot inherit a stale reason.
- No predicate changed outcome: the same plans are accepted and rejected as
  before, only the message text differs.

## BUG 1 tests

`test/plan-diag.spec.ts` (new) drives the real `WORKFLOW_SCRIPT` through
`runWorkflowScript` from `test/helpers.ts`, one case per distinguishable
refusal, 36 cases in total:

- 33 wave cases asserting `wave 1 task 1: <field> ...`, covering not-an-object,
  title / objective / expectedOutput (not-a-string, empty, over-bound), context
  (not-a-string, over-bound), acceptanceCriteria (not a list, empty, over the
  item bound, item not a string, item over the character bound, exact
  duplicate, duplicate after normalization), constraints (not a list, over the
  item bound, item not a string, item over the character bound), id
  (not-a-string, over-bound, invalid characters), originGoalId (not-a-string,
  over-bound) and dependsOn (not a list, over the item bound, item not a
  string, empty item, item over the bound);
- 2 flat cases asserting `task N: <field> ...` and that the message carries no
  wave prefix;
- 1 resubmit case: a refused answer followed by a valid one reports
  `plan.source === 'planner'`, an empty `plan.error`, and no Plan entry.

Every rejection case also asserts `report.plan.source === 'fallback'`, that the
Plan entry of `report.errors` equals `report.plan.error` verbatim, and that
`assertWorkflowReport` does not throw - so the fallback still validates and the
accept/reject set did not change.

## BUG 2: the 20 lint warnings

`npx oxlint src test --ignore-pattern 'src/client/*.js'` printed 20 warnings and
exited 0 at HEAD (re-measured this pass from a `git archive HEAD src test`
extract outside the tree: "Found 20 warnings and 0 errors", 231 files). All 20
are cleared in place, semantics unchanged:

1. src/redact.ts - unnecessary escape in the key-value pattern class.
2. src/team-engine.ts - removed the unused private `activationParent` (its
   behaviour lives in `withActivationParent`; no reference remains in src, test
   or lib).
3-4. src/index.ts - dropped the unused `MAX_TIMER_DELAY_MS` and
   `WorkflowReport` imports.
5. src/records.ts - `Array.from(pendingSpawnReleaseListeners)` instead of a
   spread, still a snapshot of the set.
6. test/delivery.spec.ts - three unused destructured params aliased
   (`status: _status`, `attempts: _attempts`, `error: _error`) so the keys
   still leave `rest`.
7. test/iterate.spec.ts - dropped the unused `LoopError` import.
8. test/null-collapse.spec.ts - dropped the unused `failureClassForCode`
   import.
9-10. test/panel-links.spec.ts - bound the member and run titles, asserted
   `typeof` and then a non-zero length, so the non-empty-string check is intact.
11. test/replan.spec.ts - dropped the unused `task` import.
12-13. test/soak-gaps-logic.spec.ts and test/step-count-unify.spec.ts - the
   never-assigned `rendering` is now a `const` typed as the union and assigned
   `undefined`, so the fake `useState` still takes the same branch.
14. test/timeout.spec.ts - the unused `runArgs` / `runConfig` bindings are
   aliased with a leading underscore; the call is unchanged.
15. test/timeout-config.spec.ts - removed the unused `TaskRow` interface.
16. test/unload-drain.spec.ts - `Array.from(this.handlers.get(name) ?? [])`
   instead of a spread, still a snapshot of the set.
17. test/waves.spec.ts - dropped the unused `run` binding.

(Counts 3-4, 9-10 and 12-13 are two warnings each; the numbered list above
groups the 20 warnings by site.)

## Commands run and results

| Command | Result |
| --- | --- |
| `timeout 120 npx oxlint src test --ignore-pattern 'src/client/*.js'` (baseline extract of HEAD) | Found 20 warnings and 0 errors, 231 files, exit 0 |
| `timeout 120 npx oxlint src test --ignore-pattern 'src/client/*.js'` (working tree) | Found 0 warnings and 0 errors, 232 files, exit 0 |
| `timeout 120 npx tsc -p tsconfig.json --noEmit` | exit 0 |
| `timeout 120 npx vitest run test/plan-diag.spec.ts` | 36 passed |
| `timeout 120 npx vitest run` on the 18 specs covering the touched files | 18 files, 333 tests passed |
| `timeout 120 npm run build` | exit 0 (2.9 s) |
| `timeout 120 npm run verify:lib` | exit 0: "lib/ at 8d0cc58e is the build of src/ at 8d0cc58e (357 files, byte-identical)" |
| `grep -c "is not a valid task" lib/script-parts/plan-norm.js` | 0 |
| `grep -n "acceptanceCriteria is empty" lib/script-parts/plan-norm.js` | line 397 |
| `grep -n "id has invalid characters" lib/script-parts/plan-norm.js` | line 412 |

The 18 specs were plan-diag, waves, planner-resubmit, iterate-plan, replan,
redact, records-redaction, team-engine, plugin-lifecycle, timeout, unload-drain,
delivery, panel-links, step-count-unify, soak-gaps-logic, iterate,
null-collapse and timeout-config.

The full suite (135 files, 2354 tests) was run in the previous pass, before the
two extra constraints cases were added to the new spec; this pass re-ran the new
spec (36 cases, including the two additions) and the 18 required specs.

The pre-change lint dump was kept in `.tmp/` during the earlier pass and deleted;
the baseline re-measurement above came from a `git archive` extract that was also
deleted. The tree carries only the intended source, test, `lib/` and evidence
changes, and nothing is committed.
