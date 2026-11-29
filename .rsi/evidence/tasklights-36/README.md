# tasklights-36 · 任务灯展示（三步进度条 + 点开展示 + 调用栏压到输入框上沿）

- 日期：2026-11-29（Asia/Singapore）· 级别：**CONFIRMED**（源码 + 本树门禁 + 隔离 fork 真机）
- 分支：`feat/tasklights-36`（worktree `.tmp/wt-tasklights-36`），基线 `main` 尖端 **`d1ff68e`**，版本仍 `0.13.65`
- 需求来源：`.rsi/evidence/pending-requirements-2026-11-29.md` §4
- **本块不合并、不 push、不打 tag、不抬版本；没有碰 live `~/.dsh`、没有重启 3080。**

## 0. 一句话结论

任务卡下方改成用户要的**三步小方块进度条**（执行 → 检查 → 复核）：干完一步绿一步，任务落定后不再画它没走过的步，
所以**做完就是满格**；点**规划**列出全部子任务的进度，点**子任务**同时看到它的进度条和调用；调用栏量到
**输入框上沿**（390 与 1440 实测间距 **0**，控制台无错误）。门禁 `tsc=0` / `lint 14w0e` / 六份 spec **271** /
全量 **125 文件 2214 通过**。

## 1. 改了什么（源码）

| 位置 | 变化 |
| --- | --- |
| `src/client/progress-tab.js` | `PANEL_RING_KEYS` → `PANEL_STEP_KEYS`；`panelRings` → `panelSteps`（走过的步才画，落定后丢掉没走的步）；任务节点 `rings` → `steps`；`ProgressPanelLights` 拆成 `ProgressPanelSteps`（三步条）+ `ProgressPanelChecks`（五验）；`ProgressPanelTaskList` 供规划打开；`ProgressPanelSheet` 带 inline 高度；新增 `progressPanelScrollBox` / `progressPanelSheetHeight`；`progressPanelReveal` 改成滚滚动盒到「抽屉顶 = 盒顶 + 8」；量尺在两帧 + 320 ms + 输入框 `ResizeObserver` 三处收敛；CSS 用 `.gw-progress-block` / `.gw-progress-pnode-steps` / `.gw-progress-sheet-tasks`，删掉 `.gw-progress-sheet-room` |
| `src/client/i18n.js` | `progress.ring.*`（六条）→ `progress.step.execute|check|review`；`progress.panel.rings` → `progress.panel.steps`；`progress.panel.legend.rings` → `progress.panel.legend.steps` |
| `src/client/shell.js` | 导出 `sheetHeight: progressPanelSheetHeight`（供用例量尺） |
| `src/client/index.js` / `lib/client.js` | 拼装产物，逐字节相同（**470344** 字节，`sha256 1884f0b5…7acdf`） |
| 六份 spec | 六环两组 → 三步条；钩子计数、颜色、图例、控件数、抽屉高度/揭示、退役名同步 |
| 文档 | `CHANGELOG.md` `[Unreleased]`；`DESIGN-progress-tab.md` §27（取代 §26.3）；`DECISIONS.md` D-182 |

**为什么不是「留着六灯、任务结束时全点亮」**：那是替事件流勾选没发生的事（`summarize` 真的还没跑）；
**为什么不是固定三格**：交付链没配监工时 `复核` 永远不跑，卡片就永远差一格——正是这次要修的 bug。
完整理由与被否的替代方案见 D-182。

## 2. 门禁（本树实测，`gate/`）

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 类型 | `npx tsc -p tsconfig.json --noEmit` | **EXIT 0**（`gate/typecheck.out`） |
| Lint | `npm run lint` | **14 warnings / 0 errors**，219 文件（`gate/lint.out`） |
| 相关 spec | `npx vitest run` 六份（panel / panel-model / connector / client / i18n / soak-gaps） | **271 passed**，`SPEC_EXIT=0`（`gate/targeted-specs.out`） |
| 全量 | `npm test`（build + vitest） | **125 files / 2214 passed**，`EXIT=0`，170 s（`gate/full-test.out`） |
| 产物 | `npm run build` + `cmp src/client/index.js lib/client.js` | 相同；`gate/build.out` 记字节与 sha256 |

## 3. 真机 soak（隔离 fork，`soak-readings.json` + `shots/`）

| 项 | 做法 |
| --- | --- |
| 克隆 | `node scripts/clone-profile.mjs --src ~/.dsh/profiles/web --home <scratch>/dsh-home --name web-soak` → `parity 5/5`、`14 declared, 0 unresolved`（只读克隆，live 不被写） |
| 安装 | 把本块的 `lib/` + `package.json` 覆盖进 fork 的 `node_modules/dsh-grok-workflow`；`lib/client.js` sha256 == 构建 sha256（`1884f0b5…`） |
| 启动 | `DSH_HOME=<scratch>/dsh-home`、`HOME=<scratch>/home`、端口 **3199**（避开 3080/3081）、真模型 `agent2api/deepseek-v4.1-flash`（网关 `127.0.0.1:18088`） |
| 真活 | 模型实际调用 `grok_workflow`，规划宣布 **2 个计划任务**（单元测试为何用桩 / 进度页为何显示每步） |
| 驱动 | Playwright + Chromium 155 无头，1440×900 → 768×900 → 390×844 |

| 读数 | 值 |
| --- | --- |
| 进行中两卡 | 各 3 块：`execute:doing`、`check:pending`、`review:pending`（一步一绿；未开始是空心灰） |
| 点规划 | 抽屉列 2 个任务行 + 6 块（名字、状态词、与卡同一条） |
| 点子任务 | 该任务 3 块 + 1 条调用行 |
| 390 抽屉 | `y=84 h=592 bottom=676`，输入框上沿 `676` → **间距 0** |
| 1440 抽屉 | `y=84 h=688 bottom=772`，输入框上沿 `772` → **间距 0** |
| 完成态 | 1440/768/390 两卡每块都 `done`（满格） |
| 控制台 | `consoleErrors: []`、`pageErrors: []` |

截图：`shots/01-1440-running.png`（两卡三步条）、`02-1440-plan-open.png`（规划列全子任务）、
`03-1440-task-open.png`（子任务进度+调用）、`04-390-sheet.png`（390 抽屉底=输入框上沿）、
`05-1440-done.png` / `06-768-done.png` / `07-390-done.png`（满格）。

**改前对照（不是猜）**：release 0.13.65 的真机截图 `.rsi/evidence/blue-guardian-34/soak-local/shots/fixed-1440-running.png`
里，一张进行中的任务卡有 **6 个点、只亮 2 个**，这正是「任务结束也不满」的成因；当时的调用抽屉上限是
`max-height: min(50vh, 240px)`，且没有任何把底边压到输入框的测量。

## 4. 收尾与红线

- 隔离实例已停：`ss` 上 3199 无监听；scratch（克隆、home、overlay、shots）随 `.tmp` 删除。
- 线上 3080：`curl` 返回 **401**（活实例，没有被本块触碰或重启）。
- **照实记**：`~/.dsh/profiles/web` 下确有 09:05 之后被改的文件（`.plugin-manager/logs/…`、`node_modules/.modules.yaml`），
  **不是本块写的**——本块在 live 上只读（克隆），所有写入都在 `.tmp/soak-tasklights/` 与 worktree 内；
  那份改动来自同一时间窗里的其他会话，本块没有它的归属证据。
- 未做：合并 / push / tag / 版本号；Firefox / Safari；读屏软件；live 档案升级（红线）。
