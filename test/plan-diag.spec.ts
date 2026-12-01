import { describe, expect, it } from 'vitest'
import { resolveConfig } from '../src/config.js'
import { assertWorkflowReport } from '../src/report.js'
import { buildWorkflowRequest, WORKFLOW_SCRIPT } from '../src/script.js'
import { execution, verification } from './fixtures.js'
import { roleOf, runWorkflowScript, taskFromPrompt, type ScriptAgent } from './helpers.js'

/**
 * A rejected planned task says which field broke it.
 *
 * `normalizeTask` refuses a malformed task for a long list of reasons, and every
 * one of them used to be reported as the same sentence - "wave 1 task 1 is not a
 * valid task" - which told a planner (and a reader of the report) nothing it
 * could fix. Each refusal now carries a cause that names the field and the
 * reason, and the plan shape supplies the position: "wave 2 task 1: ..." for a
 * wave plan, "task 3: ..." for a flat one.
 *
 * These cases drive the *real* generated script through the VM harness
 * (`test/helpers.ts`), so what they assert is the message a run really puts in
 * `report.plan.error` and in the Plan entry of `report.errors` - not a
 * restatement of the source. One case per distinguishable refusal, and every
 * case also proves the run still degrades to a validated fallback report: the
 * message changed, the set of accepted and rejected plans did not.
 */

const OBJECTIVE = 'Ship the two-wave plan'

function config(overrides: Record<string, unknown> = {}) {
  return resolveConfig({ maxConcurrency: 4, maxTasks: 6, ...overrides })
}

function args(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const request = buildWorkflowRequest(OBJECTIVE, undefined, config(overrides))
  return { ...request.args, ...overrides }
}

/** One planner-shaped task, as the planner model writes it. */
function planTask(id: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id,
    title: `Task ${id}`,
    objective: `Do ${id}`,
    expectedOutput: `Output ${id}`,
    acceptanceCriteria: [`${id} works`],
    context: '',
    constraints: [],
    ...extra,
  }
}

/** A plan object in the shape the planner may return. */
function plan(waves: unknown[][]): Record<string, unknown> {
  return { waves }
}

/** An agent that answers the planner with `planned`, then verifies every task. */
function scripted(planned: unknown): ScriptAgent {
  return async (prompt, options) => {
    const role = roleOf(options.label)
    if (role === 'planner') return planned
    const taskValue = taskFromPrompt(prompt)
    if (role === 'worker') return execution(`did ${taskValue.id}`)
    return verification(taskValue)
  }
}

interface RejectionCase {
  /** What the case breaks, for the test name. */
  label: string
  /** The plan the planner answers with. */
  planned: unknown
  /** The position and the field, as the report must spell them. */
  expected: RegExp
}

const cases: RejectionCase[] = [
  {
    label: 'a task that is not an object',
    planned: plan([['not a task']]),
    expected: /wave 1 task 1: not an object/,
  },
  {
    label: 'a title that is not a string',
    planned: plan([[planTask('a', { title: 7 })]]),
    expected: /wave 1 task 1: title is missing or not a string/,
  },
  {
    label: 'an empty title',
    planned: plan([[planTask('a', { title: '   ' })]]),
    expected: /wave 1 task 1: title is empty/,
  },
  {
    label: 'a title over the character bound',
    planned: plan([[planTask('a', { title: 'x'.repeat(161) })]]),
    expected: /wave 1 task 1: title is longer than 160 characters/,
  },
  {
    label: 'an objective that is not a string',
    planned: plan([[planTask('a', { objective: null })]]),
    expected: /wave 1 task 1: objective is missing or not a string/,
  },
  {
    label: 'an empty objective',
    planned: plan([[planTask('a', { objective: '  ' })]]),
    expected: /wave 1 task 1: objective is empty/,
  },
  {
    label: 'an objective over the character bound',
    planned: plan([[planTask('a', { objective: 'x'.repeat(4001) })]]),
    expected: /wave 1 task 1: objective is longer than 4000 characters/,
  },
  {
    label: 'an expectedOutput that is not a string',
    planned: plan([[planTask('a', { expectedOutput: 3 })]]),
    expected: /wave 1 task 1: expectedOutput is missing or not a string/,
  },
  {
    label: 'an empty expectedOutput',
    planned: plan([[planTask('a', { expectedOutput: '' })]]),
    expected: /wave 1 task 1: expectedOutput is empty/,
  },
  {
    label: 'an expectedOutput over the character bound',
    planned: plan([[planTask('a', { expectedOutput: 'x'.repeat(4001) })]]),
    expected: /wave 1 task 1: expectedOutput is longer than 4000 characters/,
  },
  {
    label: 'a context that is not a string',
    planned: plan([[planTask('a', { context: 42 })]]),
    expected: /wave 1 task 1: context is not a string/,
  },
  {
    label: 'a context over the character bound',
    planned: plan([[planTask('a', { context: 'x'.repeat(4001) })]]),
    expected: /wave 1 task 1: context is longer than 4000 characters/,
  },
  {
    label: 'acceptanceCriteria that is not a list',
    planned: plan([[planTask('a', { acceptanceCriteria: 'a works' })]]),
    expected: /wave 1 task 1: acceptanceCriteria is not a list/,
  },
  {
    label: 'empty acceptanceCriteria',
    planned: plan([[planTask('a', { acceptanceCriteria: [] })]]),
    expected: /wave 1 task 1: acceptanceCriteria is empty/,
  },
  {
    label: 'more acceptance criteria than the item bound',
    planned: plan([[planTask('a', { acceptanceCriteria: Array.from({ length: 21 }, (_, index) => `criterion ${index}`) })]]),
    expected: /wave 1 task 1: acceptanceCriteria has more than 20 items/,
  },
  {
    label: 'a criterion that is not a string',
    planned: plan([[planTask('a', { acceptanceCriteria: ['a works', 5] })]]),
    expected: /wave 1 task 1: acceptanceCriteria item 2 is not a string/,
  },
  {
    label: 'a criterion over the character bound',
    planned: plan([[planTask('a', { acceptanceCriteria: ['x'.repeat(1001)] })]]),
    expected: /wave 1 task 1: acceptanceCriteria item 1 is longer than 1000 characters/,
  },
  {
    label: 'a repeated criterion',
    planned: plan([[planTask('a', { acceptanceCriteria: ['a works', 'a works'] })]]),
    expected: /wave 1 task 1: acceptanceCriteria repeats an entry$/,
  },
  {
    label: 'criteria that collide after normalization',
    planned: plan([[planTask('a', { acceptanceCriteria: ['A works.', 'a works'] })]]),
    expected: /wave 1 task 1: acceptanceCriteria repeats an entry after normalization/,
  },
  {
    label: 'constraints that are not a list',
    planned: plan([[planTask('a', { constraints: 'be quick' })]]),
    expected: /wave 1 task 1: constraints is not a list/,
  },
  {
    label: 'a constraint that is not a string',
    planned: plan([[planTask('a', { constraints: [7] })]]),
    expected: /wave 1 task 1: constraints item 1 is not a string/,
  },
  {
    label: 'more constraints than the item bound',
    planned: plan([[planTask('a', { constraints: Array.from({ length: 21 }, (_, index) => `constraint ${index}`) })]]),
    expected: /wave 1 task 1: constraints has more than 20 items/,
  },
  {
    label: 'a constraint over the character bound',
    planned: plan([[planTask('a', { constraints: ['x'.repeat(1001)] })]]),
    expected: /wave 1 task 1: constraints item 1 is longer than 1000 characters/,
  },
  {
    label: 'an id that is not a string',
    planned: plan([[planTask('a', { id: 7 })]]),
    expected: /wave 1 task 1: id is not a string/,
  },
  {
    label: 'an id over the character bound',
    planned: plan([[planTask('a', { id: 'x'.repeat(65) })]]),
    expected: /wave 1 task 1: id is longer than 64 characters/,
  },
  {
    label: 'an id with invalid characters',
    planned: plan([[planTask('bad id')]]),
    expected: /wave 1 task 1: id has invalid characters/,
  },
  {
    label: 'an originGoalId that is not a string',
    planned: plan([[planTask('a', { originGoalId: 7 })]]),
    expected: /wave 1 task 1: originGoalId is not a string/,
  },
  {
    label: 'an originGoalId over the character bound',
    planned: plan([[planTask('a', { originGoalId: 'x'.repeat(65) })]]),
    expected: /wave 1 task 1: originGoalId is longer than 64 characters/,
  },
  {
    label: 'dependsOn that is not a list',
    planned: plan([[planTask('a', { dependsOn: 'b' })]]),
    expected: /wave 1 task 1: dependsOn is not a list/,
  },
  {
    label: 'a dependency over the item bound',
    planned: plan([[planTask('a', { dependsOn: Array.from({ length: 17 }, (_, index) => `t${index}`) })]]),
    expected: /wave 1 task 1: dependsOn has more than 16 entries/,
  },
  {
    label: 'a dependency that is not a string',
    planned: plan([[planTask('a', { dependsOn: [7] })]]),
    expected: /wave 1 task 1: dependsOn item 1 is not a string/,
  },
  {
    label: 'an empty dependency id',
    planned: plan([[planTask('a', { dependsOn: ['  '] })]]),
    expected: /wave 1 task 1: dependsOn item 1 is empty/,
  },
  {
    label: 'a dependency id over the character bound',
    planned: plan([[planTask('a', { dependsOn: ['x'.repeat(65)] })]]),
    expected: /wave 1 task 1: dependsOn item 1 is longer than 64 characters/,
  },
]

describe('a rejected planned task names the position and the field', () => {
  for (const testCase of cases) {
    it(`rejects ${testCase.label}`, async () => {
      const run = await runWorkflowScript(WORKFLOW_SCRIPT, args(), scripted(testCase.planned))
      // Fail-closed: the bad plan is refused whole and the run degrades to the
      // fallback plan, which still produces a validated report.
      expect(run.report.plan.source).toBe('fallback')
      expect(run.report.plan.error).toMatch(testCase.expected)
      // The rejection travels into the report's own error list verbatim, so a
      // reader (and the gate's failure summary) sees which field broke the plan.
      const planError = run.report.errors.find(entry => entry.phase === 'Plan')
      expect(planError?.message).toBe(run.report.plan.error)
      expect(planError?.message).toMatch(testCase.expected)
      expect(() => assertWorkflowReport(run.report, OBJECTIVE, config())).not.toThrow()
    })
  }
})

describe('a rejected flat plan names the task and the field', () => {
  const flatCases: RejectionCase[] = [
    {
      label: 'a malformed id',
      planned: { tasks: [planTask('a'), planTask('bad id')] },
      expected: /task 2: id has invalid characters/,
    },
    {
      label: 'an empty expectedOutput',
      planned: { tasks: [planTask('a', { expectedOutput: '  ' })] },
      expected: /task 1: expectedOutput is empty/,
    },
  ]

  for (const testCase of flatCases) {
    it(`rejects ${testCase.label}`, async () => {
      const run = await runWorkflowScript(WORKFLOW_SCRIPT, args(), scripted(testCase.planned))
      expect(run.report.plan.source).toBe('fallback')
      expect(run.report.plan.error).toMatch(testCase.expected)
      // The flat shape has no waves: the position must not borrow a wave prefix.
      expect(run.report.plan.error).not.toContain('wave ')
      const planError = run.report.errors.find(entry => entry.phase === 'Plan')
      expect(planError?.message).toBe(run.report.plan.error)
      expect(() => assertWorkflowReport(run.report, OBJECTIVE, config())).not.toThrow()
    })
  }
})

describe('a resubmitted plan does not inherit the previous rejection', () => {
  it('accepts a valid plan after a refused one and reports no error', async () => {
    let plannerCalls = 0
    const agent: ScriptAgent = async (prompt, options) => {
      const role = roleOf(options.label)
      if (role === 'planner') {
        plannerCalls += 1
        // First answer is missing its criteria; the resubmit is valid. The cause
        // of the first refusal must not survive into this run's report.
        return plannerCalls === 1
          ? plan([[planTask('a', { acceptanceCriteria: [] })]])
          : plan([[planTask('a')]])
      }
      const taskValue = taskFromPrompt(prompt)
      if (role === 'worker') return execution(`did ${taskValue.id}`)
      return verification(taskValue)
    }
    const run = await runWorkflowScript(WORKFLOW_SCRIPT, args(), agent)
    expect(plannerCalls).toBe(2)
    expect(run.report.plan.source).toBe('planner')
    expect(run.report.plan.error).toBe('')
    expect(run.report.errors.find(entry => entry.phase === 'Plan')).toBeUndefined()
    expect(() => assertWorkflowReport(run.report, OBJECTIVE, config())).not.toThrow()
  })
})
