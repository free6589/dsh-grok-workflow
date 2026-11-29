import { openTaskboard } from '../lib/taskboard/store.js'
import { mkdtempSync, writeFileSync, utimesSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const LOCK = '.store.jsonl.lock'
const dir = mkdtempSync(join(tmpdir(), 'lockperm-'))
const lock = join(dir, LOCK)
writeFileSync(lock, '')
const old = Date.now() / 1000 - 3600
utimesSync(lock, old, old)
for (let i = 1; i <= 3; i++) {
  const board = await openTaskboard(dir, { lockStaleMs: 50, lockTimeoutMs: 120 })
  let outcome = 'acquired'
  try { await board.create({ id: `r${i}`, title: `r${i}` }) } catch (e) { outcome = `${e?.code ?? 'unknown'}: ${String(e?.message ?? e).slice(0,80)}` }
  console.log(JSON.stringify({ round: i, outcome, lockStillPresent: existsSync(lock) }))
}
rmSync(dir, { recursive: true, force: true })
