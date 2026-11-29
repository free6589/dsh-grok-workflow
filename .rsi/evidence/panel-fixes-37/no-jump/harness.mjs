/**
 * Real-browser readings for "点节点不跳顶" (panel-fixes-37, block 2).
 *
 * O que é real (what is real): the shipped bundle `src/client/index.js` — the very file the
 * Host serves to the browser — its own scoped stylesheet, Chromium's layout engine, a real
 * scrolling column and a real `click()` on a node's own `<button>`.
 *
 * O que não é (what is not): React. The bundle is mounted through a small hook-faithful
 * renderer (`useState` cells, `useEffect` deps, `ref` attachment) because this repository
 * carries no React dependency; the vitest specs substitute React the same way. Here the
 * substitution runs against real layout, which is what a scroll jump is made of.
 *
 * Usage: node harness.mjs <label> [--shots]
 * Writes readings.<label>.json next to this file.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..', '..', '..', '..')
const PW = '/home/fish/.local/share/mise/installs/node/26.8.1/lib/node_modules/@playwright/cli/node_modules/playwright/index.mjs'

const label = process.argv[2] ?? 'run'
const shoot = process.argv.includes('--shots')
const bundlePath = join(ROOT, 'src', 'client', 'index.js')
const bundle = readFileSync(bundlePath, 'utf8')
const sha = execFileSync('sha256sum', [bundlePath], { encoding: 'utf8' }).split(' ')[0]

const scratch = join(ROOT, '.tmp', 'no-jump-harness-' + label)
rmSync(scratch, { recursive: true, force: true })
mkdirSync(join(scratch, 'shots'), { recursive: true })

const LOADER_SHIM = 'window.__ModuleLoader__ = { load: (spec) => { window.__spec = spec } };'

const DRIVER = String.raw`
(function () {
  const spec = window.__spec
  let bundle = null
  const requireForBundle = (id) => {
    if (id === 'react') return React
    throw new Error('the bundle must not require ' + id + ' at load time')
  }

  // ───────────────────────── hook-faithful React ─────────────────────────
  const instances = new Map()
  let dirty = false
  let current = null

  function storeOf(type) {
    if (!instances.has(type)) instances.set(type, { index: 0, cells: [], deps: [], effects: [] })
    return instances.get(type)
  }

  const React = {
    createElement: (type, props, ...children) => {
      const element = { type, props: props || {}, children: children.flat(Infinity) }
      if (typeof type === 'function') {
        const previous = current
        current = storeOf(type)
        try { return type(element.props) } finally { current = previous }
      }
      return element
    },
    useState: (initial) =>{ 
      const scope = current
      const at = scope.index++
      if (at >= scope.cells.length) scope.cells[at] = typeof initial === 'function' ? initial() : initial
      return [scope.cells[at], (next) =>{ 
        const value = typeof next === 'function' ? next(scope.cells[at]) : next
        if (!Object.is(value, scope.cells[at])){ 
          scope.cells[at] = value
          dirty = true
        }
      }]
    },
    useEffect: (fn, deps) => {
      const scope = current
      const at = scope.index++
      const previous = scope.deps[at]
      scope.deps[at] = deps
      const changed = deps === undefined || previous === undefined ||
        deps.length !== previous.length || deps.some((value, index) => value !== previous[index])
      if (changed) scope.effects.push(fn)
    },
    useMemo: (factory) => factory(),
    useRef: (initial) => {
      const scope = current
      const at = scope.index++
      if (at >= scope.cells.length) scope.cells[at] = { current: initial === undefined ? null : initial }
      return scope.cells[at]
    },
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
  }

  bundle = spec.factory(requireForBundle)

  // ───────────────────────────── the DOM ─────────────────────────────
  const mountEl = document.getElementById('mount')

  function build(node, parent) {
    if (node === null || node === undefined || node === false || node === true) return
    if (typeof node === 'string' || typeof node === 'number') {
      parent.appendChild(document.createTextNode(String(node)))
      return
    }
    if (Array.isArray(node)) {
      for (const child of node) build(child, parent)
      return
    }
    if (typeof node !== 'object' || !('type' in node)) return
    const { type, props, children } = node
    if (typeof type === 'function') {
      const previous = current
      current = storeOf(type)
      try { build(type(props), parent) } finally { current = previous }
      return
    }
    const element = document.createElement(type)
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null) continue
      if (key === 'ref') {
        if (value !== null && typeof value === 'object') value.current = element
        continue
      }
      if (key === 'key' || key === 'children') continue
      if (key === 'className') { element.className = String(value); continue }
      if (key === 'style' && typeof value === 'object') { Object.assign(element.style, value); continue }
      if (key.startsWith('on') && typeof value === 'function') {
        element.addEventListener(key.slice(2).toLowerCase(), (event) => { value(event); render() })
        continue
      }
      element.setAttribute(key, String(value))
    }
    for (const child of children) build(child, element)
    parent.appendChild(element)
  }

  let rootType = null
  let rootProps = null

  function render(){ 
    for (let pass = 0; pass < 40; pass++){ 
      dirty = false
      const scope = storeOf(rootType)
      scope.index = 0
      scope.effects = []
      current = null
      const tree = React.createElement(rootType, rootProps)
      mountEl.replaceChildren()
      build(tree, mountEl)
      for (const effect of scope.effects) effect()
      if (!dirty) return
    }
    throw new Error('the page did not settle in 40 passes')
  }

  // ─────────────────────── scroll instrumentation ───────────────────────
  const scrollCalls = []
  const nativeScrollIntoView = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = function (...args) {
    scrollCalls.push({ method: 'scrollIntoView', args: JSON.parse(JSON.stringify(args)), target: this.className || this.tagName })
    return nativeScrollIntoView.apply(this, args)
  }
  const nativeScrollTo = Element.prototype.scrollTo
  Element.prototype.scrollTo = function (...args) {
    scrollCalls.push({ method: 'scrollTo', args: JSON.parse(JSON.stringify(args)), target: this.className || this.tagName })
    return nativeScrollTo.apply(this, args)
  }
  const nativeScrollTop = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')
  Object.defineProperty(Element.prototype, 'scrollTop', {
    configurable: true,
    get() { return nativeScrollTop.get.call(this) },
    set(value) {
      scrollCalls.push({ method: 'scrollTop=', value, target: this.id || this.className || this.tagName })
      nativeScrollTop.set.call(this, value)
    },
  })

  // ─────────────────────────── the run ───────────────────────────
  const BASE = 1750000000000
  function member(seq, label, phase, outcome) {
    const entry = {
      seq, label, phase, childId: 'child-' + seq, order: seq - 1,
      startedAt: BASE + seq * 60000, endedAt: BASE + seq * 60000 + 20000,
    }
    if (outcome !== undefined) entry.outcome = outcome
    return entry
  }
  const run = {
    runId: 'r-no-jump',
    name: '任务团队 · 两个任务',
    anchorSeq: 1,
    details: [],
    members: [
      member(1, '规划助手', '规划', 'completed'),
      member(2, '执行', '任务 1 · 建表', 'failed'),
      member(3, '执行', '任务 1 · 建表', 'completed'),
      member(4, '执行', '任务 2 · 写文档'),
    ],
  }
  const translator = bundle.GROK_WORKFLOW_INTERNALS.translator('zh')
  const snapshot = { runs: [run], activeRun: run }

  const column = document.getElementById('column')
  const composer = document.querySelector('[data-composer-card]')

  function boxOf(selector) {
    const element = document.querySelector(selector)
    if (element === null) return null
    const rect = element.getBoundingClientRect()
    return {
      top: Math.round(rect.top), bottom: Math.round(rect.bottom), height: Math.round(rect.height),
      inlineHeight: element.style.height === '' ? null : element.style.height,
      position: getComputedStyle(element).position,
    }
  }

  function readings(stage) {
    const viewport = window.innerHeight
    const figure = boxOf('.gw-progress-figure')
    const sheet = boxOf('[data-gw-progress-sheet]')
    const header = boxOf('[data-gw-progress-bar]')
    return {
      stage,
      viewport,
      scrollTop: column.scrollTop,
      scrollHeight: column.scrollHeight,
      clientHeight: column.clientHeight,
      header,
      figure,
      sheet,
      composerTop: Math.round(composer.getBoundingClientRect().top),
      sheetGapToComposer: sheet === null ? null : Math.round(composer.getBoundingClientRect().top - sheet.bottom),
      figureInView: figure === null ? null : figure.top < viewport && figure.bottom > 0,
      sheetInView: sheet === null ? null : sheet.top < viewport && sheet.bottom > 0,
      openedNodes: Array.from(document.querySelectorAll('[data-gw-progress-pnode]')).map((node) => ({
        id: node.getAttribute('data-gw-progress-pnode'),
        expanded: node.querySelector('.gw-progress-pnode-body') === null
          ? null
          : node.querySelector('.gw-progress-pnode-body').getAttribute('aria-expanded'),
      })),
      scrollCalls: scrollCalls.slice(),
    }
  }

  function clickNode(id) {
    const body = document.querySelector('[data-gw-progress-pnode="' + id + '"] .gw-progress-pnode-body')
    if (body === null) throw new Error('no node body for ' + id)
    scrollCalls.length = 0
    body.click()
    return body.tagName
  }

  window.__harness = {
    mount() {
      rootType = bundle.GROK_WORKFLOW_PROGRESS.component
      rootProps = {
        t: translator,
        progressT: translator,
        useGrokProgress: (select) => select(snapshot),
      }
      render()
      return readings('mounted')
    },
    click: clickNode,
    readings,
    bundle: { id: spec.id, sha: '` + sha + `' },
  }
})()
`

const page = '<!doctype html>\n<html lang="zh"><head><meta charset="utf-8">\n<style>\n' +
  'html, body { margin: 0; height: 100%; font: 14px/1.5 system-ui, sans-serif; }\n' +
  '#column { position: relative; height: 100%; overflow-y: auto; overflow-x: hidden; }\n' +
  '#mount { display: block; padding: 0 16px 24px; }\n' +
  '#composer { position: fixed; left: 0; right: 0; bottom: 0; height: 120px; background: #fff; border-top: 1px solid #ccc; z-index: 9; }\n' +
  '</style></head>\n<body>\n' +
  '<div id="column"><div id="mount"></div></div>\n' +
  '<div data-composer-card id="composer"></div>\n' +
  '<script>' + LOADER_SHIM + '</script>\n' +
  '<script>' + bundle + '</script>\n' +
  '<script>' + DRIVER + '</script>\n' +
  '</body></html>\n'

const pagePath = join(scratch, 'page.html')
writeFileSync(pagePath, page)

const { chromium } = await import(PW)
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage'] })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' })
const tab = await context.newPage()
const consoleErrors = []
tab.on('console', (message) =>{  if (message.type() === 'error') consoleErrors.push(message.text()); process.stdout.write('CONSOLE ' + message.text() + '\n') })
tab.on('pageerror', (error) => consoleErrors.push('pageerror: ' + String(error)))

await tab.goto('file://' + pagePath, { waitUntil: 'load' })
await tab.waitForTimeout(300)

const shots = []
const record = { label, bundleSha256: sha, viewport: '1440x900', readings: [], consoleErrors, shots }

const mounted = await tab.evaluate(() => window.__harness.mount())
record.readings.push(mounted)
if (shoot) {
  const path = join(scratch, 'shots', '01-' + label + '-before.png')
  await tab.screenshot({ path })
  shots.push(path)
}

await tab.waitForTimeout(400)
record.readings.push(await tab.evaluate(() => window.__harness.readings('settled')))
await tab.evaluate(() => window.__harness.click('plan'))
await tab.waitForTimeout(700)
record.readings.push(await tab.evaluate(() => window.__harness.readings('after-plan-click')))
if (shoot) {
  const path = join(scratch, 'shots', '02-' + label + '-plan-open.png')
  await tab.screenshot({ path })
  shots.push(path)
}

await tab.evaluate(() => window.__harness.click('t1'))
await tab.waitForTimeout(700)
record.readings.push(await tab.evaluate(() => window.__harness.readings('after-task-click')))
if (shoot) {
  const path = join(scratch, 'shots', '03-' + label + '-task-open.png')
  await tab.screenshot({ path })
  shots.push(path)
}

await browser.close()

const out = join(HERE, 'readings.' + label + '.json')
writeFileSync(out, JSON.stringify(record, null, 2) + '\n')
const settled = record.readings.find((reading) => reading.stage === 'settled')
const afterPlan = record.readings.find((reading) => reading.stage === 'after-plan-click')
const afterTask = record.readings.find((reading) => reading.stage === 'after-task-click')
process.stdout.write(JSON.stringify({
  label,
  bundleSha256: sha,
  scrollTop: { settled: settled.scrollTop, afterPlan: afterPlan.scrollTop, afterTask: afterTask.scrollTop },
  figureTop: { settled: settled.figure && settled.figure.top, afterPlan: afterPlan.figure && afterPlan.figure.top, afterTask: afterTask.figure && afterTask.figure.top },
  figureInView: { afterPlan: afterPlan.figureInView, afterTask: afterTask.figureInView },
  sheet: { afterPlan: afterPlan.sheet, afterTask: afterTask.sheet },
  sheetGapToComposer: { afterPlan: afterPlan.sheetGapToComposer, afterTask: afterTask.sheetGapToComposer },
  scrollCalls: { afterPlan: afterPlan.scrollCalls, afterTask: afterTask.scrollCalls },
  consoleErrors,
  written: out,
}, null, 2) + '\n')
