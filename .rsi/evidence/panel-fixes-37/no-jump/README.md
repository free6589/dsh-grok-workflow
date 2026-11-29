# panel-fixes-37 · 点节点不跳顶（调用在流程图下方按内容展开，页面不动）

- 日期：2026-11-29（Asia/Singapore）· 级别：**CONFIRMED**（源码 + 本树门禁 + 真实 Chromium 布局）
- 分支：`fix/no-jump-37`（worktree `.agents/worktrees/fix/no-jump-37`），基线 `main` 尖端 **`ad15bbe`**，版本仍 `0.13.66`
- 需求来源：`.rsi/evidence/pending-requirements-2026-11-29.md` §7 第二条（原文：「点节点跳顶：点规划/子任务后页面自动滚到顶、调用顶格展示，流程图被顶出屏幕。要求：点击后页面不滚动，调用在流程图下方自然展开，视线不用挪。」）
- 本块属于 `panel-fixes-37` 的第二块（第一块是「汇总提前亮」，另一执行者做）。证据放本目录 `no-jump/` 子目录，避免与第一块的证据文件同名冲突。
- **本块不合并、不 push、不打 tag、不抬版本；没有碰 live `~/.dsh`、没有重启 3080。**

## 0. 一句话结论

点节点后页面不再滚动：删掉了「把滚动盒滚到抽屉顶」的揭示逻辑（`progressPanelReveal`）和「把抽屉拉到输入框上沿」的高度测量（`progressPanelSheetHeight` / `scrollBox`），抽屉回到页面正常文档流里、在下方的流程图之后按内容自身高度展开。真实 Chromium 实测：点规划、点子任务前后 `scrollTop` 恒为 **0**，流程图 `top` 恒为 **110 px**（原位不动、整幅可见），且整页 **0 次** `scrollIntoView`/`scrollTop=` 调用。

## 1. 症状与根因（改前实测，不是推测）

`b686853`（tasklights-36）为了让调用栏「底边压到输入框上沿」，做了两件事：按「滚动盒顶 → 输入框上沿 − 8」算出抽屉高度写成 inline `height`，再用 `progressPanelReveal` 把滚动盒的 `scrollTop` 设成「抽屉顶 − 8」。于是抽屉变成整栏高，且一打开就把滚动盒滚到抽屉顶——流程图被顶到滚动区上方看不见。

真实 Chromium（1440×900，滚动列 + 覆盖底部的输入框卡；见 `harness.mjs`）读数 `readings.before.json`：

| 阶段 | `scrollTop` | 流程图 `top` | 抽屉 | `scrollTop=` 写 |
| --- | --- | --- | --- | --- |
| 初始 | 0 | 110 | 无 | — |
| 点「规划」后 | 0 | 110 | h=193，无 inline 高 | 1 次（写 270，被 0 高度上限夹住） |
| 点「任务 1」后 | **206** | **-96（顶部出屏）** | **h=771（inline `771px`）** | 1 次（写 270） |

`shots/03-before-task-open.png` 即改前截图：整屏只剩「调用」抽屉，流程图被推到屏幕最上沿只剩一条。

## 2. 改了什么（源码）

| 位置 | 变化 |
| --- | --- |
| `src/client/progress-tab.js` | 删 `progressPanelReveal` / `progressPanelScrollBox` / `progressPanelSheetHeight` 三个函数；删 ProgressView 里「量抽屉高」的 effect 与「揭示抽屉」的 effect，以及 `sheetHeight` state、`sheetRef`、panelProps 的 `sheetHeight`；`ProgressPanelSheet` 改为（`nodes, props`）不再写 inline `height`；`.gw-progress-sheet` 上方注释改为「cap 是唯一高度，随内容长，不顶页」 |
| `src/client/shell.js` | 导出表去掉 `revealSheet` / `sheetHeight` 两个测试钩子（函数已不存在） |
| `src/client/index.js` / `lib/client.js` | 由九个 fragment 重新拼装，`cmp` 逐字节相同（**466760** 字节，`sha256 5c83703d…f2c`） |
| `test/progress-no-jump.spec.ts`（新增） | 红绿钉子：① 产物里没有任何 `scrollIntoView`/`scrollTop`/`scrollTo(`；② 真点一次节点（跑 `useEffect`、挂 `ref`、每个盒子可被「滚动」并记录）后 `scrollRequests` 为空、抽屉无 inline 高；③ 点规划同样无滚动请求 |
| `test/progress-panel.spec.ts` | 删掉两个测揭示/量高的用例，换成一个「抽屉在文档流、无 inline 高、cap 唯一」的用例；Bundle 接口去掉 `revealSheet`/`sheetHeight` |
| `test/soak-gaps-responsive.spec.ts` | 删掉「sheet reveal」用例与其接口成员 |

**为什么整段删，而不是「只在抽屉被顶出屏幕时才滚」**：操作者的原话是「点击后页面不滚动」，任何条件滚动都还会跳；抽屉本来就在流程图下方的文档流里，不滚它也看得见（往下拉一屏即可），所以「不滚」是完整读法。

## 3. 门禁（本树实测，`gate/`）

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 类型 | `npx tsc -p tsconfig.json --noEmit` | **EXIT 0**，无诊断（`gate/typecheck.out`） |
| Lint | `npm run lint` | **14 warnings / 0 errors**，222 文件，EXIT 0（`gate/lint.out`；与基线 14w0e 一致，未新增告警） |
| 相关 spec | `npx vitest run` 八份（no-jump / panel / panel-model / connector / screen-walk / soak-gaps / i18n-parity / client） | **8 files / 281 passed**，`SPEC_EXIT=0`（`gate/targeted-specs.out`） |
| 全量 | `npm test`（build + vitest） | **127 files / 2237 passed**，`TEST_EXIT=0`，181.26 s（`gate/full-test.out`） |
| 产物 | `node scripts/build-client.mjs` + `cmp src/client/index.js lib/client.js` | 相同，两文件同形 **466760** 字节、同 `sha256 5c83703d…f2c`（`gate/build.out`） |

## 4. 真实 Chromium 布局读数（`harness.mjs` → `readings.before.json` / `readings.after.json`）

做法：把**宿主真正发给浏览器的产物** `src/client/index.js` 注入一个真实的滚动列（`#column`，`overflow-y:auto`）与覆盖底部的输入框卡（`[data-composer-card]`），用这份产物自带的样式表渲染；点节点是真点 `.gw-progress-pnode-body` 按钮。React 用一个最小但如实的替身（`useState` 单元格、`useEffect` 依赖去重、`ref` 挂载），并在 `Element.prototype` 上装了 `scrollIntoView`/`scrollTo`/`scrollTop` 监听器，所以任何程序滚动都会被记下来。**布局、样式、点击与滚动都是真的；被替换的只有 React 运行时**（本仓库不带 React 依赖，仓库里的 spec 也是这么替身的）。

改后（`readings.after.json`）：

| 阶段 | `scrollTop` | 流程图 `top` | 抽屉 | `scrollTop=`/`scrollIntoView` |
| --- | --- | --- | --- | --- |
| 初始 | 0 | 110 | 无 | 0 |
| 点「规划」后 | **0** | **110** | h=193，无 inline 高，`position: static` | **0** |
| 点「任务 1」后 | **0** | **110** | h=335，无 inline 高，`position: static` | **0** |

`consoleErrors: []`、`pageErrors: []`。截图：`shots/01-before-before.png`…`03-before-task-open.png`（改前）与 `01-after-initial.png`、`02-after-plan-open.png`、`03-after-task-open.png`（改后：流程图完整在顶部，抽屉在下方展开）。

## 5. 红绿钉子（新增 spec 的「红先」验证）

把 `src/client/index.js` 临时换回 HEAD（改前）版本，跑 `test/progress-no-jump.spec.ts`：用例 2/3 都在 `scrollRequests` 上失败（`expected [{  method: 'scrollIntoView', … } ] to have a length of +0 but got 1`），用例 1 在源码文本上失败；恢复改后版本后 3/3 全绿。即钉子确实能抓住这次回归。

## 6. 收尾与红线

- 本块只在 worktree `.agents/worktrees/fix/no-jump-37` 内改动与提交；未合入 main、未 push、未打 tag、未抬版本。
- 未碰 live `~/.dsh`、未重启 3080、未写任何密钥、未连接 phone / 远程设备。
- 临时文件（`.tmp/no-jump-harness-*`、`.tmp/full-test.out`）用 `.tmp/`（gitignored），提交前删除；证据只留本目录。
- **照实记（与 §27 的取舍）**：上一手 D-182 已写明「抽屉整栏高、打开时图被顶上去」是「拉高到输入框上沿」的代价，并预告「若操作者只想要高度随内容，下一手改成内容高」。本块即那条下一手：抽屉改为**内容高**（cap 72vh/560px），代价是不再贴住输入框上沿——这是「点击后页面不滚动」的必然结果，操作者这次明确要的就是不滚。见 `docs/knowledge/DECISIONS.md` D-183、`DESIGN-progress-tab.md` §28。

## 7. 如实记：一次并发下的偶发失败

清跑整套之前，有一次 `npm test` 是在我同时跑另一个 vitest + 一个无头 Chromium 的时段里跑的，`test/reliability.spec.ts`
的「files a deliberate stop under its own category」偶发报 `run did not start`（`vi.waitFor` 超时，与进度页无关）。
单独重跑该文件 **19/19 绿**；之后**无并发**清跑整套 **127 files / 2237 passed，TEST_EXIT=0**（`gate/full-test.out`）。
此条照实记录，结论以清跑为准。
