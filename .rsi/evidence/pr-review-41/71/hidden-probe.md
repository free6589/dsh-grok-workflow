# PR #71 阻塞缺陷的实证：hidden 被内联 display 覆盖

## 方法
本仓库的客户端是真实 React（`src/client/index.js:29-30` → `const h = React.createElement`），
所以 `h('div', { style: panelStyles.phaseList, hidden: !open })` 会同时落到
同一元素的**内联 style 属性**与 **hidden 属性**上。测试套只走虚拟渲染
（`test/panel-links.spec.ts:49` 用 `new Function(source)()` + `walk()` 读 props），
从不产生真实 CSS 计算，因此本缺陷在 CI 与本地门禁下均不可见。

本机无 jsdom/happy-dom/playwright，故用系统自带的 `/usr/bin/chromium --headless=new` 做真实 CSS 计算。

## 探针 1：最小复现
文件 `.tmp/cascade-probe/cascade-test.html`（已随本目录留档），关键行：
```html
<div id="a" hidden style="display:flex;flex-direction:column;gap:4px">A</div>
<div id="b" hidden>C</div>
<div id="c" style="display:flex;flex-direction:column;gap:4px">D</div>
```
命令：
```
timeout 120 /usr/bin/chromium --headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage \
  --user-data-dir=<mktemp> --virtual-time-budget=3000 --dump-dom file://$PWD/cascade-test.html
```
输出（页面脚本写入 DOM 后由 dump-dom 序列化）：
```json
{"a_hidden_with_inline_display_flex":"flex","a_offsetHeight":18,
 "b_hidden_only":"none","c_inline_display_only":"flex"}
```
`a` = hidden + 内联 display:flex → **flex / 高度 18px**（仍可见）
`b` = 仅 hidden → none（正常隐藏）

## 探针 2：用本 PR 的实际内联样式
`.tmp/cascade-probe/exact-style-probe.html` 内联值逐字取自 `src/client/task-panel.js` 的
`panelStyles.phaseList`（:287）与 `panelStyles.members`（:297）：
```html
<div id="run-closed" hidden style="display:flex;flex-direction:column;gap:4px;min-width:0;padding:4px 0 0 min(16px, 4vw)">
  <div id="run-row" hidden style="display:flex;flex-direction:column;gap:2px;min-width:0;padding:0 0 0 min(16px, 4vw)">member row</div>
</div>
```
命令同上（user-data-dir 用 mktemp，跑完即删）。输出：
```json
{
 "runPanel_hiddenAndPhaseListStyle": "flex",
 "runPanel_renderedHeight": 22,
 "phaseMembers_hiddenAndMembersStyle": "flex",
 "phaseMembers_renderedHeight": 18,
 "runPanel_inAriaTree": true
}
```
`runPanel_inAriaTree: true` 是 `el.hidden === true`，即属性确实存在——
说明不是 React 没写属性，而是**属性存在但被内联 display 压过去**。

## 结论
闭合态下 run 面板与 phase 成员列表都以 `display:flex` 渲染、占 22px / 18px 实际高度。
折叠交互在真实浏览器里失效，属于 #71 引入的可见性回归。

## 环境
- chromium: /usr/bin/chromium（`--headless=new`，需独立 `--user-data-dir`，否则报
  "Failed to create a unique user data directory"）
- 本仓库无 jsdom / happy-dom / playwright（`node_modules` 与 dsh checkout 均已确认）