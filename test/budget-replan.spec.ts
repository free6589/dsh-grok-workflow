import { describe, expect, it } from 'vitest'
import { resolveConfig } from '../src/config.js'
import { assertWorkflowReport } from '../src/report.js'
import { REPLAN_LIMITS } from '../src/replan.js'
import { buildWorkflowRequest, maxTotalAgentsFor, routeBudgetFor, WORKFLOW_SCRIPT } from '../src/script.js'
import { execution, verification } from './fixtures.js'
import { attemptOf, roleOf, runWorkflowScript, taskFromPrompt, type ScriptAgent } from './helpers.js'
import type { NormalizedTask } from '../src/types.js'

/**
 * P1-1 (Issue #86 audit): the child-call budget used to be sized from the plan
 * the run *starts* with. With the replan channel open, a boundary merge can add
 * tasks, and every added task runs its own children, so the opening count is not
 * the worst case: a caller plan plus a boundary whose adds were accepted hit the
 * engine's AGENT_CAP with budget-exhausted before the added work could run, and
 * the report then carried more tasks than the cap's own window could validate.
 *
 * The merge refuses anything past `maxTasks` (both realms run the same rule), so
 * the request builder now sizes the per-task block from that ceiling whenever the
 * channel is open — and stays byte-identical without one.
 */

const OBJECTIVE = 'Grow the plan at the wave boundary'

function callerTask(id: string, extra: Record<string, unknown> = {}): NormalizedTask {
  return {
    id,
    title: `Task ${id}`,
    objective: `Do ${id}`,
    expectedOutput: `Output ${id}`,
    acceptanceCriteria: [`${id} works`],
    context: '',
    constraints: [],
    writesPaths: [],
    dependsOn: [],
    ...extra,
  }
}

function config(overrides: Record<string, unknown> = {}) {
  return resolveConfig({ maxConcurrency: 4, maxTasks: 8, ...overrides })
}

describe('request builder: the replan headroom is budgeted from the task ceiling', () => {
  it('sizes the cap from maxTasks when the channel is open, not from the opening plan', () => {
    const cfg = config({ replan: true })
    const budget = routeBudgetFor(cfg)
    const request = buildWorkflowRequest(OBJECTIVE, [callerTask('a')], cfg, 'zh', undefined, undefined, undefined, 'tok-budget')
    expect((request.args as { replan?: { enabled: boolean, token: string, tool: string } }).replan)
      .toEqual({ enabled: true, token: 'tok-budget', tool: expect.any(String) })
    // The per-task block is budgeted for the ceiling the merge enforces, plus the
    // boundary calls the channel allows.
    expect(request.maxTotalAgents).toBe(maxTotalAgentsFor(8, cfg.maxRetries, budget, REPLAN_LIMITS.maxBoundaries))
    // Strictly more than the opening count paid: the old formula sized the cap
    // from the one caller task.
    expect(request.maxTotalAgents).toBeGreaterThan(maxTotalAgentsFor(1, cfg.maxRetries, budget, REPLAN_LIMITS.maxBoundaries))
    // A boundary merge that adds the audited 3-9 tasks fits inside the cap
    // (1 + adds, clamped by the ceiling the merge itself enforces).
    for (const adds of [3, 6, 9]) {
      const grown = Math.min(1 + adds, 8)
      expect(maxTotalAgentsFor(grown, cfg.maxRetries, budget, REPLAN_LIMITS.maxBoundaries))
        .toBeLessThanOrEqual(request.maxTotalAgents)
    }
    // The cap the run carries is echoed honestly in the payload the report reads.
    expect(request.args.maxTotalAgents).toBe(request.maxTotalAgents)
  })

  it('keeps the cap byte-identical for a run without a replan channel', () => {
    const cfg = config({ replan: true })
    const budget = routeBudgetFor(cfg)
    const request = buildWorkflowRequest(OBJECTIVE, [callerTask('a')], cfg)
    expect('replan' in request.args).toBe(false)
    expect(request.maxTotalAgents).toBe(maxTotalAgentsFor(1, cfg.maxRetries, budget))
    expect(request.args.maxTotalAgents).toBe(request.maxTotalAgents)
  })

  it('does not shrink a plan that already fills the ceiling', () => {
    const cfg = config({ replan: true })
    const budget = routeBudgetFor(cfg)
    const full = Array.from({ length: 8 }, (_, index) => callerTask(`t${index}`))
    const request = buildWorkflowRequest(OBJECTIVE, full, cfg, 'zh', undefined, undefined, undefined, 'tok-budget')
    expect(request.maxTotalAgents).toBe(maxTotalAgentsFor(8, cfg.maxRetries, budget, REPLAN_LIMITS.maxBoundaries))
  })
})

/**
 * End to end: the audited shape. A caller plan opens the run; the boundary
 * accepts six adds; every task burns its retry and its same-call worker
 * resubmit (the corridors the per-attempt block budgets), so the child demand
 * genuinely exceeds the old opening-count cap. The scripted agent enforces the
 * cap exactly the way the engine does — the call past `maxTotalAgents` throws
 * AGENT_CAP — so the red state of this case was the audited budget-exhausted.
 */
describe('script: a boundary merge whose adds are accepted runs inside the budget', () => {
  const burnConfig = config({ replan: true })

  function chainedCallerPlan(): NormalizedTask[] {
    // Two tasks in two waves (b depends on a), the smallest caller plan that
    // opens a wave boundary: a single-task plan has no second wave, so no
    // boundary can ever fire for it.
    return [callerTask('a'), callerTask('b', { dependsOn: ['a'] })]
  }

  function boundaryAnswers(): unknown[] {
    const adds = Array.from({ length: 6 }, (_, index) => ({
      action: 'add',
      task: callerTask(`d${index + 1}`),
    }))
    return [
      { action: 'apply', reason: 'the demand needs six more tasks', edits: adds },
      { action: 'none', reason: 'nothing queued' },
    ]
  }

  /**
   * Budget-burning children, capped the way the engine caps: the call past the
   * cap throws AGENT_CAP, which the script classifies as budget-exhausted.
   *
   * Each task spends four children: attempt 1 dies on the route (one call,
   * retried), attempt 2 recovers through the same-call worker resubmit (two
   * calls) and verifies (one call). Eight tasks plus two boundary calls make
   * 34 children — one past the old opening-count cap of 33, well inside the
   * ceiling-sized one.
   */
  function cappedAgent(cap: number, answers: unknown[]): ScriptAgent {
    let calls = 0
    return async (prompt, options) => {
      calls += 1
      if (calls > cap) {
        throw Object.assign(new Error('agent cap reached'), { code: 'AGENT_CAP', fatal: true })
      }
      const role = roleOf(options.label)
      if (role === 'planner') {
        if (prompt.includes('REPLAN:')) return answers.shift() ?? { action: 'none', reason: 'nothing queued' }
        return null
      }
      const task = taskFromPrompt(prompt)
      if (role === 'worker') {
        const attempt = attemptOf(options.label)
        if (attempt === 1) throw new Error('503 Service Unavailable')
        if (prompt.includes('resubmission')) return execution(`did ${task.id}`)
        // First walk of the retry: an unusable shape, repaired by the resubmit.
        return {}
      }
      return verification(task)
    }
  }

  it('runs every added task without budget-exhausted and validates the report', async () => {
    const request = buildWorkflowRequest(OBJECTIVE, chainedCallerPlan(), burnConfig, 'zh', undefined, undefined, undefined, 'tok-budget')
    const run = await runWorkflowScript(WORKFLOW_SCRIPT, request.args, cappedAgent(request.maxTotalAgents, boundaryAnswers()))
    // The merge was accepted: plan version 2, ledger applied then empty.
    expect(run.report.plan.version).toBe(2)
    expect(run.report.plan.replans?.map(row => row.decision)).toEqual(['applied', 'none'])
    expect(run.report.plan.replans?.[0]?.addedTaskIds).toEqual(['d1', 'd2', 'd3', 'd4', 'd5', 'd6'])
    expect(run.report.plan.waves).toEqual([['a'], ['b'], ['d1', 'd2', 'd3', 'd4', 'd5', 'd6']])
    // Every task — opening plan and boundary adds alike — verified. Nothing was
    // killed by the child cap: no budget-exhausted anywhere in the report.
    expect(run.report.tasks.map(row => row.status)).toEqual(Array.from({ length: 8 }, () => 'verified'))
    expect(JSON.stringify(run.report)).not.toContain('budget-exhausted')
    expect(run.report.status).toBe('completed')
    // The burn: 8 tasks x 4 children + 2 boundary calls, all inside the cap.
    expect(run.calls).toHaveLength(34)
    // And the report is a valid report: the cap sits inside the window the host
    // validates against even though the run ended with more tasks than it
    // started with.
    expect(() => assertWorkflowReport(run.report, OBJECTIVE, burnConfig)).not.toThrow()
  })
})
