/**
 * W-P2-1 (Issue #86 phase 1): an unlimited deadline (`timeoutMs: 0`) plus a
 * caller abort used to wait forever when the engine never settled its run
 * result — the abort listener asked the engine to cancel, but the post-start
 * wait raced nothing, so the caller hung with no report.
 *
 * The fix: after a caller abort with no deadline armed, the run waits a bounded
 * settle window for the engine; past the window it returns its own cancelled
 * report (stop cause `caller`) instead of waiting forever. The deadline path
 * (`timeoutMs > 0`) already had this bound through the deadline race and keeps
 * its exact "deadline answers on time" semantics.
 *
 * Boundary: the workflow engine is replaced by a fake `ctx.workflowEngine`
 * whose run result never settles (or settles on command), so only run.ts's own
 * cancellation logic is under test. No model is called and no real engine runs.
 */
import { Context } from '@deepseek-ai/cordis'
import { Session } from '@deepseek-ai/dsh-session'
import { describe, expect, it, vi } from 'vitest'
import { resolveConfig } from '../src/config.js'
import { createActiveState, runWorkflow } from '../src/run.js'
import type { WorkflowLogger } from '../src/run.js'
import type { NormalizedTask } from '../src/types.js'

function logger(): WorkflowLogger {
  return { warn: () => {}, info: () => {} }
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

const task: NormalizedTask = {
  id: 'a',
  title: 'Task a',
  objective: 'Do a',
  expectedOutput: 'Output a',
  acceptanceCriteria: ['a works'],
  context: '',
  constraints: [],
  writesPaths: null,
}

interface FakeRun {
  id: string
  meta: { name: string, description: string }
  result: Promise<never>
  cancel: (reason?: string) => Promise<void>
  dispose: () => Promise<void>
}

/**
 * A fake engine whose run never settles. `settle` releases the result promise
 * with the given engine outcome, so a case can prove the abort-then-settle
 * path still keeps finished work through the normal cancelled branch.
 */
function fakeHangEngine(): {
  engine: { start: () => FakeRun }
  cancels: string[]
  started: () => boolean
  settle: (outcome: unknown) => void
} {
  const cancels: string[] = []
  let started = false
  let release: ((outcome: unknown) => void) | undefined
  const result = new Promise<never>(resolve => { release = resolve as never })
  const run: FakeRun = {
    id: 'fake-run-1',
    meta: { name: 'fake-hang', description: 'engine never settles on its own' },
    result,
    cancel: async (reason?: string) => { cancels.push(reason ?? '') },
    dispose: async () => {},
  }
  return {
    engine: { start: () => { started = true; return run } },
    cancels,
    started: () => started,
    settle: (outcome: unknown) => release?.(outcome),
  }
}

async function runOnce(
  ctx: Context,
  signals: AbortSignal[],
  cancelSettleMs: number,
): Promise<Awaited<ReturnType<typeof runWorkflow>>> {
  return runWorkflow({
    ctx: ctx as never,
    config: resolveConfig({ timeoutMs: 0, maxConcurrency: 1, maxTasks: 6 } as never),
    state: createActiveState(),
    logger: logger(),
    agent: { session: Session.create('sess-cancel-bound' as never) } as never,
    objective: 'cancel bound: the engine must not hang the caller',
    callerTasks: [task],
    failureMode: 'report',
    signals,
    cancelSettleMs,
  })
}

describe('unlimited deadline + caller abort (W-P2-1)', () => {
  it('returns a bounded cancelled report when the engine hangs after the abort', async () => {    const fake = fakeHangEngine()
    const ctx = new Context()
    ctx.provide('workflowEngine', fake.engine)
    const controller = new AbortController()

    const startedAt = Date.now()
    const pending = runOnce(ctx, [controller.signal], 50)
    // Wait until the engine has actually been asked to start, then let the run
    // reach its post-start wait, so the abort lands in the window the bug lives
    // in, not in the pre-start branch. A fixed delay raced startup on slower
    // machines: the abort fired before `start()` and the case failed without a
    // product defect.
    await vi.waitFor(() => expect(fake.started()).toBe(true))
    await delay(0)
    controller.abort()
    const outcome = await pending
    const elapsed = Date.now() - startedAt

    expect(outcome.ok).toBe(false)
    expect(outcome.cause).toBe('cancelled')
    expect(outcome.report.stop?.cause).toBe('caller')
    expect(outcome.report.status).toBe('failed')
    expect(fake.cancels.length).toBeGreaterThan(0)
    expect(fake.cancels[0]).toContain('cancelled by its caller')
    // Bounded: well under the 5 s vitest timeout the old code used to hit.
    expect(elapsed).toBeLessThan(5_000)
  })

  it('keeps the engine\'s settled cancelled work when it settles inside the window', async () => {
    const fake = fakeHangEngine()
    const ctx = new Context()
    ctx.provide('workflowEngine', fake.engine)
    const controller = new AbortController()

    const pending = runOnce(ctx, [controller.signal], 2_000)
    controller.abort()
    // The engine settles after the abort, inside the settle window, with a
    // value that carries no verifiable work: keepCancelledWork repairs it into
    // the failed/partial cancelled report instead of a bare stop message.
    fake.settle({ stopReason: 'cancelled', value: undefined })
    const outcome = await pending

    expect(outcome.ok).toBe(false)
    expect(outcome.cause).toBe('cancelled')
    expect(outcome.report.stop?.cause).toBe('caller')
  })
})
