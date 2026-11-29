import{ readFileSync } from 'node:fs'
import{ describe, expect, it } from 'vitest'

/**
 * 点节点不跳顶 — opening a node must never move the page.
 *
 * The operator's report (2026-11-29): tapping 规划 or a task card scrolled the page, showed the
 * calls sheet at the top of the column and pushed the figure off the screen. The cause was an
 * effect that scrolled the column onto the sheet whenever a node opened. The fix: the sheet
 * stands in the page's own flow under the figure and nothing scrolls programmatically.
 *
 * Two pins, both red before the fix:
 *
 * 1. the shipped bundle no longer asks any element to scroll (`scrollIntoView` / `scrollTo` /
 *    a `scrollTop` write), so no code path can move the reader's place;
 * 2. driving a real open — the node's `onClick`, then the render it causes — issues no scroll
 *    request at all, and the sheet it draws carries no inline height.
 *
 * The bundle is mounted the way the host mounts it (a stub `__ModuleLoader__` and a stub React),
 * with three additions: `useEffect` really runs (with dep dedupe), `ref` props attach to the
 * rendered element, and every element can be "scrolled" so a stray request is recorded instead
 * of silently swallowed.
 */

const SOURCE = readFileSync(new URL('../src/client/index.js', import.meta.url), 'utf8')

type Element ={ type: unknown, props: Record<string, unknown>, children: unknown[] }

interface ProgressMember {
  seq: number
  label: string
  phase?: string
  childId: string
  order: number
  startedAt?: number
  endedAt?: number
  outcome?: string
}

interface ProgressRun {
  runId: string
  name: string
  anchorSeq: number
  members: ProgressMember[]
  details: unknown[]
}

type Translator = (key: string, params?: Record<string, unknown>) => string

interface Bundle {
  GROK_WORKFLOW_DICT: Record<string, unknown>
  GROK_WORKFLOW_INTERNALS:{ translator: (locale: string) => Translator }
  GROK_WORKFLOW_PROGRESS: {
    component: (props: Record<string, unknown>) => unknown
    css: string
  }
}

type ScrollRequest ={ method: string, options: unknown }

/** Every scroll request the mounted page made, in order. */
const scrollRequests: ScrollRequest[] = []

/** The hook cells of the render in progress: state survives a re-render, effects are queued. */
type Cells ={ index: number, cells: unknown[], deps: Array<unknown[] | undefined>, effects: Array<() => void> }

let rendering: Cells | undefined

function loadBundle(): Bundle {
  let registration:{ id: string, factory: (require: (id: string) => unknown) => Bundle } | undefined
  const record = globalThis as unknown as{ window?:{ __ModuleLoader__?:{ load(spec: never): void } } | undefined }
  const previous = record.window
  record.window ={ __ModuleLoader__:{ load: (spec) =>{ registration = spec } } }
  try {
    new Function(SOURCE)()
  } finally {
    record.window = previous
  }
  expect(registration?.id).toBe('dsh-grok-workflow')
  const react = {
    createElement: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]): unknown => {
      const element ={ type, props: props ?? {}, children: children.flat(Infinity) as unknown[] } as Element & {
        scrollIntoView: (options: unknown) => void
        scrollTo: (options: unknown) => void
        getBoundingClientRect: () =>{ top: number, left: number, width: number, height: number, bottom: number, right: number }
      }
      // A rendered box can be "scrolled": a stray request is recorded, not swallowed.
      element.scrollIntoView = (options: unknown) => { scrollRequests.push({ method: 'scrollIntoView', options }) }
      element.scrollTo = (options: unknown) => { scrollRequests.push({ method: 'scrollTo', options }) }
      element.getBoundingClientRect = () => ({ top: 0, left: 0, width: 0, height: 0, bottom: 0, right: 0 })
      const ref = element.props.ref
      if (ref !== null && ref !== undefined && typeof ref === 'object') (ref as{ current: unknown }).current = element
      if (typeof type === 'function') {
        const store: Cells ={ index: 0, cells: [], deps: [], effects: [] }
        const previousCells = rendering
        rendering = store
        try {
          const tree = (type as (value: Record<string, unknown>) => unknown)(element.props)
          for (const effect of store.effects) effect()
          return tree
        } finally {
          rendering = previousCells
        }
      }
      return element
    },
    useState: (initial: unknown) => {
      const cells = rendering
      const value = typeof initial === 'function' ? (initial as () => unknown)() : initial
      if (cells === undefined) return [value, () => {}]
      const at = cells.index++
      if (at >= cells.cells.length) cells.cells[at] = value
      return [cells.cells[at], (next: unknown) => {
        cells.cells[at] = typeof next === 'function' ? (next as (value: unknown) => unknown)(cells.cells[at]) : next
      }]
    },
    useEffect: (effect: () => void, deps?: Array<unknown>) => {
      const cells = rendering
      if (cells === undefined) return
      const at = cells.index++
      const previous = cells.deps[at]
      cells.deps[at] = deps
      const changed = deps === undefined || previous === undefined ||
        deps.length !== previous.length || deps.some((value, index) => value !== previous[index])
      if (changed) cells.effects.push(effect)
    },
    useMemo: (factory: () => unknown) => factory(),
    useRef: (initial: unknown) => {
      const cells = rendering
      if (cells === undefined) return{  current: initial === undefined ? null : initial }
      const at = cells.index++
      if (at >= cells.cells.length) cells.cells[at] ={  current: initial === undefined ? null : initial }
      return cells.cells[at]
    },
    useSyncExternalStore: (_subscribe: unknown, getSnapshot: () => unknown) => getSnapshot(),
  }
  return registration!.factory((id) => {
    if (id === 'react') return react
    throw new Error('the bundle must not require ' + id + ' at load time')
  })
}

/** Every element of a stub tree, depth first. */
function walk(node: unknown, out: Element[] = []): Element[] {
  if (node === null || node === undefined || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const child of node) walk(child, out)
    return out
  }
  const element = node as Element
  if ('type' in element && 'props' in element) {
    out.push(element)
    walk(element.children, out)
  }
  return out
}

function hooksOf(tree: unknown, name: string): Element[] {
  return walk(tree).filter((element) => Object.prototype.hasOwnProperty.call(element.props, name))
}

function hookOf(tree: unknown, name: string): Element {
  const found = hooksOf(tree, name)[0]
  expect(found, 'no element carries ' + name).toBeDefined()
  return found!
}

const bundle = loadBundle()
const progress = bundle.GROK_WORKFLOW_PROGRESS
const zh = bundle.GROK_WORKFLOW_INTERNALS.translator('zh')

const BASE = Date.parse('2026-11-29T08:00:00+08:00')

function member(seq: number, label: string, phase: string, outcome?: string): ProgressMember {
  return {
    seq,
    label,
    phase,
    childId: 'child-' + seq,
    order: seq - 1,
    startedAt: BASE + seq * 60_000,
    endedAt: BASE + seq * 60_000 + 20_000,
    ...outcome === undefined ? {} :{ outcome },
  }
}

/** 进行中: two plan tasks, one of them still open — the shape the figure is built for. */
function runningRun(): ProgressRun {
  return {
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
}

/**
 * One page, rendered on demand: state cells and effect deps persist between renders the way
 * React keeps them, and effects run after each pass, so a scroll effect would fire here.
 */
function mount(run: ProgressRun) {
  const cells: unknown[] = []
  const deps: Array<unknown[] | undefined> = []
  const snapshot ={ runs: [run], activeRun: run }
  const props = {
    t: zh,
    progressT: zh,
    useGrokProgress: (select: (value: unknown) => unknown) => select(snapshot),
  }
  return () => {
    const store: Cells ={ index: 0, cells, deps, effects: [] }
    const previous = rendering
    rendering = store
    let tree: unknown
    try {
      tree = progress.component(props)
    } finally {
      rendering = previous
    }
    for (const effect of store.effects) effect()
    return tree
  }
}

/** Click one node's own button the way a reader does and return the render it caused. */
function clickNode(render: () => unknown, id: string): unknown {
  const page = render()
  const button = walk(page).find((element) => String(element.props['data-gw-progress-pnode-open']) === id)
  expect(button, 'the page drew no clickable node ' + id).toBeDefined()
  const onClick = button!.props.onClick
  expect(typeof onClick, 'node ' + id + ' has no click handler').toBe('function')
  ;(onClick as (event: unknown) => void)({ target: null, currentTarget: null })
  return render()
}

describe('点节点不跳顶: opening a node never scrolls the page', () => {
  it('carries no programmatic scroll in the shipped bundle at all', () => {
    // The whole class of bug — scrollIntoView / scrollTo / a `scrollTop` write — is absent:
    // nothing in the page can move the reader's place, by construction.
    expect(SOURCE).not.toContain('scrollIntoView')
    expect(SOURCE).not.toContain('scrollTop')
    expect(SOURCE).not.toContain('scrollTo(')
  })

  it('opens a task without issuing any scroll request, and draws the sheet with no inline height', () => {
    scrollRequests.length = 0
    const render = mount(runningRun())
    // The first paint draws no sheet, and it never scrolls.
    expect(hooksOf(render(), 'data-gw-progress-sheet')).toHaveLength(0)
    expect(scrollRequests, 'the first paint must not scroll').toHaveLength(0)

    const opened = clickNode(render, 't1')
    const sheets = hooksOf(opened, 'data-gw-progress-sheet')
    expect(sheets, 'the task calls open in the sheet under the figure').toHaveLength(1)
    // The sheet carries no inline height: opening it cannot have moved anything, and nothing
    // measured a height onto it either.
    expect(sheets[0]!.props.style, 'the sheet must carry no inline height').toBeUndefined()
    expect(scrollRequests, 'opening a node must not ask the browser to scroll').toHaveLength(0)
  })

  it('opens 规划 without issuing any scroll request either', () => {
    scrollRequests.length = 0
    const render = mount(runningRun())
    render()
    const opened = clickNode(render, 'plan')
    expect(hookOf(opened, 'data-gw-progress-sheet')).toBeDefined()
    expect(hooksOf(opened, 'data-gw-progress-sheet-tasks').length).toBeGreaterThan(0)
    expect(scrollRequests, 'opening the plan must not ask the browser to scroll').toHaveLength(0)
  })
})
