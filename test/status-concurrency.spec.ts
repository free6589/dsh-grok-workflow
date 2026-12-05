import { mkdtemp, rm, utimes } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it } from 'vitest'
import { Session, appendPluginRecord } from '@deepseek-ai/dsh-session'
import { PROGRESS_RUN_START } from '../src/records.js'
import { workflowStatusText } from '../src/command.js'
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

describe('/workflow status and concurrent runs', () => {
  it('does not combine the latest journal run with another run\'s newer checkpoint write', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'workflow-status-concurrent-'))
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

    const text = workflowStatusText(session, dir)
    expect(text).toContain('Last run: 新 run (run-new)')
    expect(text).toContain('new-task')
    expect(text).not.toContain('old-task')
  })
})

describe('/workflow status on a page with no session yet', () => {
  it('answers without borrowing another session\'s run or its path', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'workflow-status-nosession-'))
    scratch.push(dir)
    const other = Session.create('sess-status-other' as never)
    await checkpoint(dir, 'run-other', 'other-task', other.id)

    const text = workflowStatusText(undefined, dir)
    expect(text).toContain('no session yet')
    expect(text).not.toContain('run-other')
    expect(text).not.toContain('other-task')
    expect(text).not.toContain(dir)
  })
})

describe('/workflow status never prints this machine\'s layout', () => {
  it('names the checkpoint file without the absolute directory', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'workflow-status-redact-'))
    scratch.push(dir)
    const session = Session.create('sess-status-redact' as never)
    appendPluginRecord(session, PROGRESS_RUN_START, { runId: 'run-redact', name: 'redact run' } as never)
    const path = await checkpoint(dir, 'run-redact', 'task-a', session.id)

    const text = workflowStatusText(session, dir)
    expect(text).toContain('Resumable checkpoint:')
    expect(text).toContain(basename(path))
    // Under home the answer says `~/…`, elsewhere `…/name`; either way the
    // directory the reader resolved is not in the text.
    expect(text).toMatch(/\((?:~|…)\//)
    expect(text).not.toContain(dir)
  })
})
