import { openTaskboard } from '../lib/taskboard/store.js'
import { mkdtempSync, writeFileSync, utimesSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'

const LOCK = '.store.jsonl.lock'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function deadPid() {
  const child = spawn(process.execPath, ['-e', ''], { stdio: 'ignore' })
  const code = await new Promise((r) => child.once('exit', r))
  return child.pid
}

async function probe(label, content, { staleMs = 50, timeoutMs = 150 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'lockprobe-'))
  const lock = join(dir, LOCK)
  writeFileSync(lock, content)
  const old = Date.now() / 1000 - 10
  utimesSync(lock, old, old)
  const board = await openTaskboard(dir, { lockStaleMs: staleMs, lockTimeoutMs: timeoutMs })
  let outcome = 'acquired'
  try {
    await board.create({ id: 'probe', title: 'probe' })
  } catch (error) {
    outcome = `${error?.code ?? 'unknown'}: ${String(error?.message ?? error).slice(0, 90)}`
  }
  const present = existsSync(lock)
  console.log(JSON.stringify({ label, content: content.replace(/\n/g, '\\n'), outcome, lockStillPresent: present }))
  rmSync(dir, { recursive: true, force: true })
}

await probe('A-empty-lock-file', '')
await probe('B-garbage-content', 'not-a-pid\n')
await probe('C-live-own-pid', `${process.pid}\n`)
const dead = await deadPid()
await sleep(50)
await probe('D-dead-owner-pid', `${dead}\n`)
await probe('E-negative-pid', '-5\n')
