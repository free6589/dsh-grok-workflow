// Render the shipped ProgressView to static HTML through the same stub React the specs use,
// then let the browser measure the Guardian square itself. Two pages: one run whose stream
// recorded a monitor (the square is drawn) and one that did not (it must not be).
import { readFileSync, writeFileSync } from 'node:fs'

const root = '/home/fish/projects_mine/dsh-grok-workflow'
const source = readFileSync(`${root}/src/client/index.js`, 'utf8')
let registration
const g = globalThis
g.window = { __ModuleLoader__: { load: (spec) => { registration = spec } } }
new Function(source)()
g.window = undefined

const rendering = { index: 0, cells: [] }
const hooks = {
  useState(initial) {
    const at = rendering.index++
    if (at >= rendering.cells.length) rendering.cells[at] = typeof initial === 'function' ? initial() : initial
    const set = (next) => { rendering.cells[at] = typeof next === 'function' ? next(rendering.cells[at]) : next }
    return [rendering.cells[at], set]
  },
}
const stubReact = {
  createElement: (type, props, ...children) => {
    const el = { type, props: props ?? {}, children: children.flat(Infinity) }
    return typeof type === 'function' ? type(el.props) : el
  },
  useState: (i) => hooks.useState(i),
  useEffect: () => {},
  useRef: (i) => ({ current: i === undefined ? null : i }),
  useMemo: (f) => f(),
  useSyncExternalStore: (_s, snap) => snap(),
}
const bundle = registration.factory((id) => {
  if (id === 'react') return stubReact
  throw new Error('unexpected require ' + id)
})
const t = bundle.GROK_WORKFLOW_INTERNALS.translator('zh')

function runOf(withGuardian, state) {
  return {
    runId: withGuardian ? 'r-square' : 'r-plain',
    name: '任务团队',
    members: [
      { seq: 1, label: '执行', phase: '任务 1 · 搭建', childId: 'c1', order: 0, outcome: 'completed' },
      { seq: 2, label: '检查', phase: '检查', childId: 'c2', order: 1, outcome: 'completed' },
    ],
    summaryFinalDraft: 1,
    stopReason: 'completed',
    ...withGuardian ? {
      guardian: {
        started: true,
        armed: state === 'disarmed' ? false : true,
        budgetMs: 7_200_000,
        ended: state === 'cancelled',
        cancelled: state === 'cancelled',
        findings: [{ seq: 3, label: '执行 3', signal: 'timeout', action: 'rescue', reason: 'workflow guardian rescued child with guidance', atMs: 2000 }],
      },
    } : {},
  }
}

function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') }
function toHtml(n) {
  if (n === null || n === undefined || n === false) return ''
  if (typeof n === 'string' || typeof n === 'number') return esc(n)
  if (Array.isArray(n)) return n.map(toHtml).join('')
  if (typeof n !== 'object' || !('type' in n)) return ''
  if (typeof n.type === 'function') return toHtml(n.type(n.props))
  const tag = n.type === 'style' ? 'style' : (typeof n.type === 'string' ? n.type : 'div')
  if (tag === 'style') return '<style>' + n.children.flat(Infinity).join('') + '</style>'
  const attrs = Object.entries(n.props ?? {})
    .filter(([k, v]) => v !== undefined && v !== null && v !== false && k !== 'children' && k !== 'onClick' && !k.startsWith('__'))
    .map(([k, v]) => {
      if (v === true) return ' ' + esc(k)
      if (k === 'className') return ' class="' + esc(v) + '"'
      return ' ' + esc(k) + '="' + esc(v) + '"'
    }).join('')
  return '<' + tag + attrs + '>' + toHtml(n.children) + '</' + tag + '>'
}

const MEASURE = `
function measure(){
  var q=function(s){return document.querySelector(s)};
  var qa=function(s){return Array.prototype.slice.call(document.querySelectorAll(s))};
  var r=function(el){var b=el.getBoundingClientRect();return {x:Math.round(b.x*100)/100,y:Math.round(b.y*100)/100,w:Math.round(b.width*100)/100,h:Math.round(b.height*100)/100}};
  var ov=function(a,b){var x=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x));var y=Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));return Math.round(x*y*100)/100};
  var page=q('.gw-progress'),bar=q('.gw-progress-bar'),sq=q('.gw-progress-guardian'),chip=q('.gw-progress-chip');
  var cs=sq?getComputedStyle(sq):null;
  var out={
    viewport:{w:window.innerWidth,h:window.innerHeight},
    squarePresent:!!sq,
    square:sq?r(sq):null,
    radius:cs?cs.borderTopLeftRadius:null,
    bg:cs?cs.backgroundColor:null,
    border:cs?cs.borderTopWidth+' '+cs.borderTopStyle+' '+cs.borderTopColor:null,
    position:cs?cs.position:null,
    header:bar?r(bar):null,
    pageRect:page?r(page):null,
    pageBg:page?getComputedStyle(page).backgroundColor:null,
    bodyBg:getComputedStyle(document.body).backgroundColor,
    chip:chip?r(chip):null,
    overlap_square_chip:sq&&chip?ov(r(sq),r(chip)):null,
    overlap_square_cards:sq?qa('.gw-progress-pnode-body').map(function(c){return ov(r(sq),r(c))}).filter(function(v){return v>0}):[],
    cardCount:qa('.gw-progress-pnode-body').length,
    figure:q('.gw-progress-figure')?r(q('.gw-progress-figure')):null,
    graph:q('.gw-progress-graph')?r(q('.gw-progress-graph')):null,
    firstCard:qa('.gw-progress-pnode-body').length?r(qa('.gw-progress-pnode-body')[0]):null,
    cardRects:qa('.gw-progress-pnode-body').map(r).slice(0,3),
    detailsBlocks:qa('[data-gw-progress-details]').length,
    tileBlocks:qa('[data-gw-progress-guardian-block]').length,
    squareCount:qa('.gw-progress-guardian').length,
    squareInHeader:!!(sq&&sq.closest&&sq.closest('.gw-progress-bar')),
    docH:document.documentElement.scrollHeight,
    docScrollWidth:document.documentElement.scrollWidth,
    clientWidth:document.documentElement.clientWidth
  };
  if(sq){
    var b=r(sq);
    var probes=[[b.x-2,b.y+b.h/2],[b.x+b.w+2,b.y+b.h/2],[b.x+b.w/2,b.y-2],[b.x+b.w/2,b.y+b.h+2]];
    out.outside=probes.map(function(p){
      var el=document.elementFromPoint(p[0],p[1]);
      var bg=el?getComputedStyle(el).backgroundColor:null;
      return {at:[Math.round(p[0]),Math.round(p[1])], hit:el?el.className:'none', bg:bg, isSquare:!!(el&&el===sq)};
    });
    out.rightGap=Math.round((r(page).x+r(page).w-(b.x+b.w))*100)/100;
    out.topGap=Math.round((b.y-r(page).y)*100)/100;
    // A click must change nothing: the mark is not a control.
    var before={docH:document.documentElement.scrollHeight,cards:qa('.gw-progress-pnode-body').length,tiles:qa('[data-gw-progress-guardian-block]').length};
    sq.click();
    out.afterClick={docH:document.documentElement.scrollHeight,cards:qa('.gw-progress-pnode-body').length,tiles:qa('[data-gw-progress-guardian-block]').length,details:qa('[data-gw-progress-details]').length};
    out.clickChanged=before.docH!==out.afterClick.docH||before.cards!==out.afterClick.cards||before.tiles!==out.afterClick.tiles;
  }
  document.getElementById('out').textContent=JSON.stringify(out);
  document.title='M:'+JSON.stringify(out).length;
}
window.addEventListener('load',function(){setTimeout(measure,300)});
`

for (const [name, withGuardian, state] of [['with', true, 'active'], ['without', false, 'active'], ['cancelled', true, 'cancelled'], ['disarmed', true, 'disarmed']]) {
  const run = runOf(withGuardian, state)
  const snapshot = { runs: [run], activeRun: run }
  rendering.index = 0
  rendering.cells = []
  const tree = bundle.GROK_WORKFLOW_PROGRESS.component({
    t, progressT: t,
    useGrokProgress: (select) => select(snapshot),
  })
  const html = '<!DOCTYPE html><html lang="zh"><head><meta charset="utf-8"><style>'
    + 'html,body{margin:0;background:#ffffff}body{font-family:sans-serif}'
    + ':root{--dsw-alias-border-l2:#d8dde4;--dsw-alias-fill-l2:#f2f4f7;'
    + '--dsw-alias-state-success-primary:#15803d;--dsw-alias-state-error-primary:#d1242f;'
    + '--dsw-alias-state-warn-primary:#b45309;--dsw-alias-state-idle-primary:#c3c9d2;'
    + '--dsw-alias-state-business-primary:#2f6fed;'
    + '--dsw-alias-label-primary:#1f2328;--dsw-alias-label-secondary:#57606a;--dsw-alias-label-inverse:#ffffff}'
    + '</style></head><body><div id="stage">' + toHtml(tree) + '</div>'
    + '<pre id="out">pending</pre><script>' + MEASURE + '</script></body></html>'
  writeFileSync(`${root}/.tmp/guardian-square/page-${name}.html`, html)
  console.log(name, 'html bytes', html.length)
}
