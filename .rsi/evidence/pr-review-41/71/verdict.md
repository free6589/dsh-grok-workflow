# PR #71 判定书 — 不合（需改：hidden 被内联 display 覆盖，折叠失效）

## 基本信息
- PR: #71 fix(a11y): connect session disclosure buttons to panels
- Head: 145e8757f10155093058484f4f8a12a7813b8c66 (fix/ui-task-panel-disclosure-controls-2026-12-01)
- 合并目标: main；审查时 origin/main = f0a1180c016b51be29b0fd68807a399f526806f2
- 类型: bugfix（可访问性：给 run / phase 折叠按钮补 aria-controls，并让被控制面板常驻 DOM）

## Diff 摘要（4 文件，+50/−33）
- `src/client/task-panel.js`（源头模块）：新增 `runPanelId` 与 `phasePanelId`，给 run 头与 phase 头加 `aria-controls`；同时把
  `open ? <panel> : null` 改为 `hidden: !open`，让被控制节点常驻 DOM（aria-controls 的目标必须存在于文档中）。
- `src/client/index.js`、`lib/client.js`：由片段组装出的同一份 bundle，改动一致。
- `test/panel-links.spec.ts`（+17）：断言 run/phase 的 `aria-controls` 指向真实存在的节点。

## CI 状态（远程，见 ci.txt）
- Node 22: pass 1m25s (run 46465939331)
- Node 24: pass 1m35s (run 46465939331)

## 冲突检查（见 conflict-check.md）
- `merge-base(origin/main, head)` = 23c2a8bc；`git merge-tree --write-tree origin/main head` 冲突行数 0。
- 真实 merge（见 merge-with-main.txt）产生干净的二亲本合并 30f464cb，工作树无残留。

## 隔离区门禁（绿，见 gate-merged.txt）
合并后的树 30f464cb（head + origin/main f0a1180c）：
- typecheck `tsc -p tsconfig.json --noEmit` → exit 0
- lint `oxlint src test --ignore-pattern 'src/client/*.js'` → exit 0，0 errors（18 warnings，既有）
- `verify:lib` → lib/ 与 src/ 构建逐字节一致（357 文件）
- 全量 `vitest run` → 134 files / 2302 tests passed

## 红绿对照（见 gate-spec-red.txt）
把 spec 实际读取的 `src/client/index.js` 与 `src/client/task-panel.js` 还原到 origin/main，保留本 PR 的测试：
- 1 failed | 16 passed；失败点 `connects run and phase disclosure buttons to their controlled panels`
  → `AssertionError: expected 'undefined' to be 'string'`（origin/main 无 aria-controls）。
- 结论：回归测试真实有效，无修复则红。

> 备注：`scripts/build-client.mjs` 在还原单个片段时会拒绝写盘（`assemble-client.mjs` 的逐字节守卫），
> 因此红色态是通过直接还原 bundle 文件取得的，这正是测试读取的那个文件。

## 阻塞缺陷（判定依据，见 hidden-probe.md）
`hidden` 只在该元素没有其他 `display` 规则时才起作用；HTML 规范明确允许作者样式覆盖 UA 的 `[hidden]{display:none}`，
内联 `style` 属于作者层且优先级最高。本 PR 恰好把两者放在同一元素上：

- `h('div', { style: panelStyles.phaseList, id: runPanelId, hidden: !open }, ...)`
  而 `panelStyles.phaseList = { display: 'flex', ... }`（task-panel.js:287）
- `h('div', { style: panelStyles.members, id: phasePanelId, hidden: !phaseOpen }, ...)`
  而 `panelStyles.members = { display: 'flex', ... }`（task-panel.js:297）

本机 Chromium（/usr/bin/chromium --headless=new）用同一组内联样式实测：
- 闭合态 run 面板 `getComputedStyle().display` = **"flex"**，`offsetHeight` = **22px**
- 闭合态 members 面板 `display` = **"flex"**，`offsetHeight` = **18px**
- 对照组：仅 `hidden` 无内联 display → "none"（正确隐藏）

即：点击折叠后箭头与 aria-expanded 说已折叠，但成员列表仍留在页面上。这是本 PR 引入的可见性回归，
而测试套只看虚拟 props（`walk(element)`），永不触碰真实 CSS，所以 CI 与本地门禁全绿也发现不了。

## 判定
**不合**。改动方向正确（aria-controls 的目标必须常驻），但落地方式把 `hidden` 与内联 `display:flex` 叠在
同一元素上，折叠在真实浏览器里失效。建议改为在 style 上切换 display，并去掉 `hidden`：

```js
h('div', { style: { ...panelStyles.phaseList, display: open ? 'flex' : 'none' }, id: runPanelId }, ...)
h('div', { style: { ...panelStyles.members,  display: phaseOpen ? 'flex' : 'none' }, id: phasePanelId }, ...)
```

已用 `gh pr review --request-changes` 提出上述具体意见。保持 OPEN，不改分支，不合并。

## 非阻塞观察
`runPanelId` 的兜底链末端是常量 `'current'`：若某个节点同时缺 `node.id`、`node.key`、`runId`、`sessionId`，
多个面板会共用同一 id。当前渲染路径每个 run 面板由一个 `props.node` 实例化（task-panel.js:474 的 slot 注册），
正常不会触发；仅记录，不作为阻塞。