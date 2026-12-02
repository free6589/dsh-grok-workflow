import { describe, expect, it } from 'vitest'
import { FIXED_MAX_ACTIVE_RUNS, FIXED_MAX_ACTIVE_RUNS_TOTAL, HARD_LIMITS } from '../src/config.js'

/**
 * Issue #86 stage 2 — the active-run entries are dead code in `HARD_LIMITS`.
 *
 * `src/config.ts` used to carry `maxActiveRuns: 4` and `maxActiveRunsTotal: 16`
 * inside `HARD_LIMITS`. No runtime or test path ever read them: the active-run
 * caps are the fixed internal constants (`FIXED_MAX_ACTIVE_RUNS` = 2 per
 * session, `FIXED_MAX_ACTIVE_RUNS_TOTAL` = 8 process-wide), and the
 * `maxActiveRuns` *configuration key* is separately retired in
 * `REMOVED_CONFIG_KEYS`. This spec pins the deletion so a reader following the
 * old memory ("hard 4 / hard 16") cannot silently reintroduce the entries
 * without also touching this test.
 */
describe('issue #86 stage 2: HARD_LIMITS carries no dead active-run entries', () => {
  it('has no maxActiveRuns / maxActiveRunsTotal keys', () => {
    expect('maxActiveRuns' in HARD_LIMITS).toBe(false)
    expect('maxActiveRunsTotal' in HARD_LIMITS).toBe(false)
  })

  it('keeps the real caps where they live: the FIXED_* constants', () => {
    // Pin the values the runtime actually enforces (src/run.ts admission path),
    // so this spec fails loudly if either cap moves for a unrelated reason.
    expect(FIXED_MAX_ACTIVE_RUNS).toBe(2)
    expect(FIXED_MAX_ACTIVE_RUNS_TOTAL).toBe(8)
  })

  it('still pins the documented engine-hook envelope (D-003)', () => {
    // The neighbouring entries are load-bearing; deleting the dead two must not
    // have disturbed them.
    expect(HARD_LIMITS.maxConcurrency).toBe(100)
    expect(HARD_LIMITS.maxRetries).toBe(3)
    expect(HARD_LIMITS.maxTasks).toBe(100)
    expect(HARD_LIMITS.maxTotalAgents).toBe(1000)
  })
})
