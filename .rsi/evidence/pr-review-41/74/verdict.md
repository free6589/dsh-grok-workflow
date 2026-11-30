# PR #74 判定书 — 合（已合并）

## 基本信息
- PR: #74 fix(a11y): make progress figure keyboard scrollable
- Head: 81e8cd019e1ee1722f81207b24d92d461ece11b9 (fix/a11y-progress-figure-keyboard-scroll-2026-12-01)
- 合并目标: main；审查时 origin/main = f0a1180c016b51be29b0fd68807a399f526806f2
- 类型: bugfix（可访问性：横向滚动的任务图容器此前不是键盘停靠点，也无可读名）

## Diff 摘要（7 文件，+35/−0）
- `src/client/i18n.js`：中英各加一个键
  - en `progress.panel.viewport`: `Scrollable workflow diagram for {run}`
  - zh `progress.panel.viewport`: `{run} 的可横向滚动工作流图`
- `src/client/progress-tab.js`：图容器加 `role: 'region'`、`tabIndex: 0`、
  `aria-label: props.t('progress.panel.viewport', { run: runName })`；
  另加一条 `.gw-progress-figure:focus-visible` 的 2px 外框（3px offset，圆角 6px）。
- `src/client/index.js`、`lib/client.js`：同上三处的组装与打包产物。
- 测试（+17）：`test/client.spec.ts` 把 `progress.panel.viewport` 纳入中英键集对照，
  并把"非交互标记不得 tabIndex"的遍历为图容器开一个例外（要求 `tabIndex === 0`）；
  `test/progress-panel.spec.ts` 同款例外；`test/progress-screen-walk.spec.ts` 新增一条断言
  region + tabIndex + 中文标签 + 该 focus-visible 规则存在于 `progress.css`。

## CI 状态（远程，见 ci.txt）
- Node 22: pass 1m30s (run 46466790241)
- Node 24: pass 1m12s (run 46466790241)

## 冲突检查（见 conflict-check.md）
- `merge-base(origin/main, head)` = 23c2a8bc；`merge-tree` 冲突行数 0。
- **注意**：本次审查期间 origin/main 已前进 16 个提交（#68、#77 已入），
  其中 #68 同样改了 `src/client/i18n.js`、`src/client/index.js`、`test/client.spec.ts`——与本 PR 同文件。
  `merge-tree` 仍报 0 冲突，真实 merge 也干净落地（二亲本合并 d9c71472，工作树无残留）。
  因此门禁在**合并后的树**上重跑，而不是只在 PR head 上跑（见 gate-merged.txt）。

## 隔离区门禁（绿，见 gate-merged.txt）
合并后树 d9c71472（head + origin/main f0a1180c）：
- typecheck → exit 0；lint → exit 0，0 errors（18 warnings，既有）
- `verify:lib` → lib/ 与 src/ 构建逐字节一致（357 文件）
- 全量 `vitest run` → 134 files / 2302 tests passed
- 该结果同时覆盖了 #68 与本 PR 在同一片 i18n 字典与 `test/client.spec.ts` 上的叠加。

## 红绿对照（见 gate-spec-red.txt）
还原 `src/client/index.js` + `src/client/i18n.js` + `src/client/progress-tab.js` 到 origin/main，
保留本 PR 测试：**2 failed**：
1. `makes the horizontally scrolling figure a named keyboard stop` —— 本 PR 的回归测试，真实失败；
2. `ships lib/client.js byte-identical to the source (no stale bundle)` —— **这一条是我构造红色态的副作用**：
   我还原了 `src/client/index.js` 但没有还原 `lib/client.js`，两者必然不再逐字节一致。
   该失败不代表 #74 有问题；绿色态下 `verify:lib` 与这条断言均通过（见 gate-merged.txt）。

## 判定
**合**。容器本就 `overflow-x: auto`，缺的只是"能被 Tab 到 + 有个可读名"，本 PR 正好补这两样，
并给 :focus-visible 加了可见焦点圈，键盘用户看得见自己在滚哪个区域。
新增 tabIndex 的两处既有断言都按"图容器例外"改写而不是放宽全局规则，改法正确。
合并命令：`gh pr merge 74 --merge`。