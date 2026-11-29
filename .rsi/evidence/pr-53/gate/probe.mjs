// Evidence probe for PR #53: exercise the real built lib of the PR head.
// In-memory only (previewBlocks never touches disk), so it cannot touch live ~/.dsh.
import {
  BLOCK_INTAKE_LIMITS,
  previewById,
  previewBlocks,
  resetPreviews,
} from './repo/lib/block/index.js'

const T0 = 1_767_225_600_000
const entry = () => ({
  title: '账本',
  objective: '把块账本写出来',
  deliverable: 'src/block/store.ts',
  acceptance: ['能追加一行', '坏行只跳过'],
  writesPaths: ['src/block/store.ts'],
})
const input = (sessionId) => ({ sessionId, objective: '探针', blocks: [entry()], now: T0 })

const out = []
const line = (s) => out.push(s)

line(`previewsTotal=${BLOCK_INTAKE_LIMITS.previewsTotal} previewsPerSession=${BLOCK_INTAKE_LIMITS.previewsPerSession}`)

// A. exactly at the cap: nothing evicted
resetPreviews()
const atCap = []
for (let i = 0; i < BLOCK_INTAKE_LIMITS.previewsTotal; i += 1) {
  atCap.push(previewBlocks(input(`s-${i}`)).previewId)
}
const aliveAtCap = atCap.filter((id) => previewById(id) !== undefined).length
line(`A at-cap(${BLOCK_INTAKE_LIMITS.previewsTotal}): alive=${aliveAtCap} first=${previewById(atCap[0]) ? 'kept' : 'gone'}`)

// B. one past the cap: exactly the oldest goes
const over = atCap[0]
const newest = previewBlocks(input('s-over')).previewId
const aliveOver = [...atCap, newest].filter((id) => previewById(id) !== undefined).length
line(`B cap+1: alive=${aliveOver} oldest=${previewById(over) ? 'kept' : 'gone'} newest=${previewById(newest) ? 'kept' : 'gone'}`)

// C. per-session floor under global pressure: session A holds 20 (its own cap),
//    then unrelated sessions push the total past 256.
resetPreviews()
const aIds = []
for (let i = 0; i < BLOCK_INTAKE_LIMITS.previewsPerSession; i += 1) {
  aIds.push(previewBlocks(input('session-A')).previewId)
}
line(`C after A fills its own cap: A alive=${aIds.filter((id) => previewById(id) !== undefined).length}/${BLOCK_INTAKE_LIMITS.previewsPerSession}`)

let filler = 0
while (aIds.every((id) => previewById(id) !== undefined) && filler < BLOCK_INTAKE_LIMITS.previewsTotal * 2) {
  previewBlocks(input(`filler-${filler}`))
  filler += 1
}
const aAlive = aIds.filter((id) => previewById(id) !== undefined).length
line(`C after ${filler} filler previews from other sessions: A alive=${aAlive}/${BLOCK_INTAKE_LIMITS.previewsPerSession}`)
line(`C  -> A's per-session set starts losing entries once the process total passes ${BLOCK_INTAKE_LIMITS.previewsTotal}`)

// D. expired-but-retained entry: still resolvable while under the cap,
//    becomes not-found once evicted by capacity (documented tradeoff).
resetPreviews()
const expired = previewBlocks(input('session-B')).previewId
const expiredStillThere = previewById(expired) !== undefined
line(`D expired entry retained under cap: ${expiredStillThere ? 'present (start would say preview-expired)' : 'absent'}`)
while (previewById(expired) !== undefined) previewBlocks(input(`flood-${Math.random()}`))
line('D same entry after capacity eviction: absent (start would now say not-found)')

console.log(out.join('\n'))
