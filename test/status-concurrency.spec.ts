import { mkdtemp, rm, utimes } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it } from 'vitest'
import { Session, appendPluginRecord } from '@deepseek-ai/dsh-session'
import { PROGRESS_RUN_START } from '../src/records.js'
import { grokStatusText } from '../src/command.js'
import { checkpointFile, readLatestCheckpointSync } from '../src/checkpoint/wiring.js'
import { writeCheckpoint } from '../src/checkpoint/writer.js'

const scratch: string[] = []

afterEach(async () => {
  await Promise.all(scratch.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

async function checkpoint(dir: string, runId: string, taskId: string, sessionId: string): Promise<string> {
  const path = checkpointFile(runId, { dir })
  await writeCheckpoint(path, {
    run: { runId, objective: runId, status: 'cancelled', sessionId },
    plan: { source: 'planner', tasks: [] },
    tasks: [{ id: taskId, title: taskId, status: 'pending', attempts: 1 }],
    time: { startedAtMs: 1, updatedAtMs: 1 },
    minContext: { objective: runId, digest: runId + '-digest' },
  })
  return path
}

describe('/grok status and concurrent runs', () => {
  it('does not combine the latest journal run with another run\'s newer checkpoint write', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'grok-status-concurrent-'))
    scratch.push(dir)
    const session = Session.create('sess-status-concurrent' as never)

    appendPluginRecord(session, PROGRESS_RUN_START, { runId: 'run-old', name: '旧 run' } as never)
    appendPluginRecord(session, PROGRESS_RUN_START, { runId: 'run-new', name: '新 run' } as never)

    const oldCheckpoint = await checkpoint(dir, 'run-old', 'old-task', session.id)
    const newCheckpoint = await checkpoint(dir, 'run-new', 'new-task', session.id)

    const now = Date.now()
    await utimes(newCheckpoint, new Date(now - 1_000), new Date(now - 1_000))
    await utimes(oldCheckpoint, new Date(now), new Date(now))

    expect(readLatestCheckpointSync({ dir, sessionId: session.id, runId: 'run-new' })?.checkpoint.run.runId).toBe('run-new')

    const text = grokStatusText(session, dir)
    expect(text).toContain('Last run: 新 run (run-new)')
    expect(text).toContain('new-task')
    expect(text).not.toContain('old-task')
  })
})
