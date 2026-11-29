
import{  readFileSync, writeFileSync } from 'node:fs'
const SOURCE = readFileSync('src/client/index.js', 'utf8')

let registration
const record = globalThis
const prevWindow = record.window
record.window ={  __ModuleLoader__:{  load: (spec) =>{  registration = spec } } }
try{  new Function(SOURCE)() } finally{  record.window = prevWindow }

let rendering
const react = {
  createElement: (type, props, ...children) => {
    const element ={  type, props: props ?? {}, children: children.flat(Infinity) }
    return typeof type === 'function' ? type(element.props) : element
  },
  useState: (initial) => {
    const cells = rendering
    const value = typeof initial === 'function' ? initial() : initial
    if (cells === undefined) return [value, () => {}]
    const at = cells.index++
    if (at >= cells.cells.length) cells.cells[at] = value
    return [cells.cells[at], (next) =>{  cells.cells[at] = typeof next === 'function' ? next(cells.cells[at]) : next }]
  },
  useEffect: () => {},
  useMemo: (f) => f(),
  useRef: (v) => ({ current: v === undefined ? null : v }),
  useSyncExternalStore: (_s, g) => g(),
}
const bundle = registration.factory((id) =>{  if (id === 'react') return react; throw new Error(id) })
const progress = bundle.GROK_WORKFLOW_PROGRESS
const zh = bundle.GROK_WORKFLOW_INTERNALS.translator('zh')

const BASE = new Date(2026, 10, 25, 8, 2).getTime()
const member = (seq, label, phase, outcome) => ({
  seq, label, phase, childId: 'child-' + seq, order: seq - 1,
  startedAt: BASE + seq * 60000, endedAt: BASE + seq * 60000 + 20000,
  ...(outcome === undefined ? {} :{  outcome }),
})
const runOf = (name, members, extra ={ }) => ({
  runId: 'r-' + name, name: '任务团队 · ' + name, anchorSeq: 1, members, details: [], ...extra,
})
const verified = () => runOf('全部验过', [
  member(1, '规划助手', '规划', 'completed'),
  member(2, '执行', '任务 1 · 建表', 'completed'),
  member(3, '检查', '任务 1 · 建表', 'completed'),
  member(4, '复核', '任务 1 · 建表', 'completed'),
  member(5, '执行', '任务 1 · 真机 soak', 'completed'),
  member(6, '人验', '任务 1 · 建表', 'completed'),
  member(7, '汇总·第1稿', '汇总', 'completed'),
],{  stopReason: 'completed', summaryFinalDraft: 1 })
const gated = () => runOf('真机没过', [
  member(1, '规划助手', '规划', 'completed'),
  member(2, '执行', '任务 1 · 建表', 'completed'),
  member(3, '检查', '任务 1 · 建表', 'completed'),
  member(4, '复核', '任务 1 · 建表', 'completed'),
  member(5, '执行', '任务 1 · 真机 soak', 'failed'),
  member(6, '人验', '任务 1 · 建表', 'completed'),
  member(7, '汇总·第1稿', '汇总', 'completed'),
],{  stopReason: 'completed', summaryFinalDraft: 1 })

function walk(node, out = []) {
  if (node === null || node === undefined || typeof node !== 'object') return out
  if (Array.isArray(node)){  for (const c of node) walk(c, out); return out }
  if ('type' in node && 'props' in node){  out.push(node); walk(node.children, out) }
  return out
}

function render(run) {
  const cells = []
  const props ={  t: zh, progressT: zh, useGrokProgress: (select) => select({ runs: [run], activeRun: run }) }
  rendering ={  index: 0, cells }
  const first = progress.component(props)
  const opener = walk(first).find((e) => Object.prototype.hasOwnProperty.call(e.props, 'data-gw-progress-pnode-open'))
  if (opener && typeof opener.props.onClick === 'function') opener.props.onClick()
  rendering ={  index: 0, cells }
  const tree = progress.component(props)
  rendering = undefined
  return tree
}

const ESC ={  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ESC[c])
const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link'])
function serialize(node) {
  if (node === null || node === undefined || node === false || node === true) return ''
  if (typeof node === 'string' || typeof node === 'number') return esc(node)
  if (Array.isArray(node)) return node.map(serialize).join('')
  const{  type, props, children } = node
  if (typeof type !== 'string') return ''
  if (type === 'style') return '<style>' + children.map((c) => (typeof c === 'string' ? c : '')).join('') + '</style>'
  const attrs = []
  for (const [k, v] of Object.entries(props)) {
    if (k === 'key' || k === 'children' || v === undefined || v === null || v === false) continue
    if (typeof v === 'function') continue
    if (k === 'className'){  attrs.push('class="' + esc(v) + '"'); continue }
    if (k === 'style' && typeof v === 'object') {
      const s = Object.entries(v).map(([p, val]) => p.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()) + ':' + val).join(';')
      attrs.push('style="' + esc(s) + '"'); continue
    }
    if (v === true){  attrs.push(k); continue }
    attrs.push(k + '="' + esc(v) + '"')
  }
  const open = '<' + type + (attrs.length ? ' ' + attrs.join(' ') : '') + '>'
  if (VOID.has(type)) return open
  return open + children.map(serialize).join('') + '</' + type + '>'
}

function page(run) {
  const body = serialize(render(run))
  return '<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>进度面板</title><style>:root{--dsw-alias-state-success-primary:#15803d;--dsw-alias-state-business-primary:#2563eb;--dsw-alias-state-idle-primary:#c3c9d2;--dsw-alias-state-warn-primary:#b45309;--dsw-alias-state-error-primary:#dc2626;--dsw-alias-label-secondary:#6b7280;--dsw-alias-label-primary:#111827;--dsw-alias-border-l2:#d1d5db;}</style><style>html,body{margin:0;padding:0;background:#fff;color:#111;font-family:-apple-system,"Segoe UI",sans-serif}#host{width:100%}</style></head><body><div id="host">' + body + '</div></body></html>'
}

writeFileSync('.tmp/w5-accept-redo/panel-verified.html', page(verified()))
writeFileSync('.tmp/w5-accept-redo/panel-gated.html', page(gated()))
console.log('rendered with trace lit')
