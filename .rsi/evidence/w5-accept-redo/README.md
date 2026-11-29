# 进度页：说明书收进问号 + 验收拆三格（`fix/w5-accept-redo`）— 2026-11-29

- 级别：**CONFIRMED**（源码 + 真实 Chromium 现场 + 隔离档案 fork 装机起服 + 门禁）
- 分支：`fix/w5-accept-redo`，从 `main` 尖端 **`59b6c07`** 开出；**未合 main、未 push**
- 需求：`.rsi/evidence/pending-requirements-2026-11-29.md` §5 §6
- 参考（**未 cherry-pick**）：已删分支 `1571b61` 的 diff 只当做法看；本分支在当前主线（已含守卫正方形 + 任务三步条，`59b6c07`）重做，
  键名按本轮要求回到 `rings`（三步条）/`checks`（三验），旧的 `steps`/五验键退场。

## 1. 改了什么

| # | 文件 | 改动 |
|---|---|---|
| 1 | `src/client/progress-tab.js` | 说明书 `ProgressPanelLegend` 改成 `<details>` 默认收起，只露一个圆形 `?`（`summary`，`aria-label`=说明）；五句仍在 `<ul>` 里，点开才见。 |
| 2 | 同上 | 验收卡五颗匿名灯 → 三格：`PANEL_CHECK_KEYS=['ledger','isolated','human']`；`panelChecks` 里 **账面验 = 检查腿 + 复核腿 + 对账行** 折一起，真机验/用户视角验各按标签/相位的词点亮。每点加 `data-gw-progress-accept-grid`。 |
| 3 | 同上 | **真机不过不发版**：`acceptState` = 真机格 `failed` 时强制 `failed`，否则用运行自己的结局。CSS 加 4 条（`.gw-progress-legend-box/-help` 与负外边距调整）。 |
| 4 | `src/client/i18n.js` | 中英两表同步：`verify.isolated/human/ledger` 改「真机验 / 用户视角验 / 账面验」；`legend.rings`（小方块三步条）/`legend.checks`（三点三验）/`legend.pending`/**新增 `legend.help`**；`panel.rings` 三步、`panel.checks` 三验。**删** `verify.machine`、`verify.model`、`panel.steps`、`legend.steps`（旧五验与旧 steps 拼法退场）。 |
| 5 | `test/i18n-parity.spec.ts` | 契约钉改三格、改 rings 命名、加 `legend.help`；把退场的四个键加进 `REDESIGN_DELETED`（再冒出来就红）。 |
| 6 | `test/progress-panel.spec.ts` | 三格计数/标题/`accept-grid`；新增「默认收起藏问号」与「真机格 failed 则验收卡 failed」两条用例。 |
| 7 | `test/progress-panel-model.spec.ts` | 账面折三源、三格状态（`ledger:failed/isolated:doing/human:done` 等）。 |
| 8 | `test/progress-connector.spec.ts`、`test/client.spec.ts` | 三格计数、键集合与注释同步。 |
| 9 | 产物 | `src/client/index.js`（fragments 拼装）与 `lib/client.js`（`npm run build`）从同一份源码重建，**逐字节相同**（见 `artifacts-sha.txt`，两者同一个 sha256）。 |
| 10 | 文档 | 新增 `docs/knowledge/ACCEPTANCE-THREE-FRAMES.md`，`docs/ACCEPTANCE.md` 加三格节。 |

## 2. 三格验收（本轮自验）

| # | 格 | 结果 | 证据 |
|---|---|---|---|
| A1 | 账面验（齐不齐） | **PASS** | `gate-typecheck.txt`（exit 0）/`gate-lint.txt`（14 w 0 e，与基线同数）/`gate-specs.txt`（5 文件 268 绿）/`gate-verifylib.txt`（提交上跑，lib 与 src 一致） |
| A2 | 真机验（装机跑一遍） | **PASS** | 见 §3：只读 fork live `web` → 装本检出 → 起服 3491 → 真 Chromium 打开、0 console/page error、真跑的就是本包 |
| A3 | 用户视角验（认不认得） | **PASS** | 见 §4：真 Chromium + 真 shipped bundle + 真 CSS，三档读数；问号收起、点开五句、验收三格、真机红则验收红 |

## 3. 真机验：隔离档案 fork + 装机 + 起服（`CONFIRMED`）

装置：`node scripts/clone-profile.mjs --src ~/.dsh/profiles/web --home .tmp/w5-accept-redo/dsh-home --name web-clone --force`
（读报告 `clone-report.json`：7230 文件、5 链、parity **5/5**、14 依赖 0 未解析、凭据**按设计脱敏 1 行**）。
装本包：`DSH_HOME=… dsh plugin --profile web-clone add "$PWD"` → 依赖读回 `link:../../../../..`，版本 **0.13.65**（`artifacts-sha.txt`）。
起服：`dsh --profile web-clone --host 127.0.0.1 --port 3491 --no-open`；**live `~/.dsh` 与 3080 实例全程未写、未重启**。

真 Chromium（`/usr/bin/chromium`，Playwright/Python）打开宿主自己打印的 URL（token 只由脚本从日志读取，**没有进入本文件或报告**）：

| 读数 | 值 | 怎么读的 |
|---|---|---|
| 页面标题 | `DeepSeek Harness` | `open_app.py` |
| console error / page error | **0 / 0** | 同上 |
| 设置可开、含「工作流」段 | 是 | 同上；截图 `shots/app-workflow-settings.png` |
| 宿主真发的是本包 | 是 | `served-bundle.json`：抓页面实际加载的 `dsh-grok-workflow/client.js`（6,836,882 B）含 `data-gw-progress-accept-grid`、`gw-progress-legend-help`、`progress.panel.legend.help`、`'Three dots: ledger / real-machine / user-perspective checks'` 四个新标记，**全 true** |

读法：新构建的包在**隔离档案里真的装上、真的被宿主起出来、页面真的加载的是它**，且零报错。线上档案没碰。

## 4. 用户视角验：真 Chromium 读真面板（`CONFIRMED`）

装置：`harness/render_panel.mjs` 用**同一套 stub React**（spec 同款）把 `src/client/index.js`（真产物）渲染成静态 HTML，
带**真 CSS**；`harness/measure.py` 在 `/usr/bin/chromium` 里按 1440 / 390 两档打开、点击、读数。读数落 `render-readings.json`。
两条 fixture：`verified`（三格全绿）、`gated`（运行 completed 但真机格 failed）。

| 项 | verified 1440 | verified 390 | gated 1440 |
|---|---|---|---|
| 说明书容器 | `DETAILS`，**默认不带 `open`** | 同左 | 同左 |
| 问号 | 文本 `?`、`aria-label=说明` | 同左 | 同左 |
| 收起时五句可见？ | **否**（`ul` 不可见） | 否 | 否 |
| 点开后可读？ | **是，5 句** | 是，5 句 | 是，5 句 |
| 五句逐字 | 亮线：走过的线 / 暗线：没走的线 / 小方块：执行、检查、复核，走完一步绿一步 / **三点：三验，账面验·真机验·用户视角验** / 暗点是还没跑到，不是没过 | 同左 | 同左 |
| 验收格数 | **3** | 3 | 3 |
| 三格标题 | 账面验 / 真机验 / 用户视角验 | 同左 | 同左 |
| 三格状态 | done / done / done | done / done / done | done / **failed** / done |
| 验收卡整体 `data-state` | `done` | `done` | **`failed`**（运行本身 completed，被真机闸压黑） |
| console error | 0 | 0 | 0 |

截图（`shots/`）：`shot-verified-1440-closed.png`（只有 `?`，无五句）、`shot-verified-1440-open.png`（五句展开）、
`shot-verified-390-open.png`（窄屏）、`shot-gated-1440-closed.png`、放大 4 倍的 `shot-accept-verified-zoom.png`（三绿点）
与 `shot-accept-gated-zoom.png`（绿-琥珀-绿，验收整体转琥珀/红）。`app-1440.png`/`app-settings.png` 是隔离实例真页面。

**诚实边界（`HYPOTHESIS` 不许当事实）**：这 4 档的 run 数据是**录制的 fixture**，不是隔离档案里跑的一轮**真模型** workflow——
本块只改了**呈现**（图例折叠、验收三格的判据与硬闸），产出的 DOM/色/字就是真 bundle 真 CSS 在真浏览器里的结果；但「用真模型跑一轮、在真宿主里点开验收看到三格」
这一条**没有跑**（`NOT_RUN`），口径同上一块（guardian-square：真实 Chromium + 真实构建产物读数，无 live 模型 run）。
静态 harness 页不自带宿主主题变量，故给面板补了 8 个 `--dsw-alias-*` 调色（取自本仓既有读数：success `#15803d`、warn `#b45309`、idle `#c3c9d2` 等），
**颜色值是 harness 补的，布局/字/结构与状态全是真产物**；真宿主里这些变量由主题提供（隔离实例真页面已证 0 报错地加载）。

## 5. 门禁（逐字命令 + 结果）

```text
npx tsc -p tsconfig.json --noEmit                      # exit 0
npm run lint                                           # 14 warnings 0 errors（219 文件，与基线同数）
TMPDIR=$PWD/.tmp npx vitest run test/i18n-parity.spec.ts \
  test/progress-panel.spec.ts test/progress-panel-model.spec.ts \
  test/progress-connector.spec.ts test/client.spec.ts   # 5 files / 268 tests passed
npm run verify:lib                                      # lib/ at <commit> is the build of src/ at <commit>（提交后跑）
```

## 6. 没做 / 边界

- **`NOT_RUN`**：隔离档案里用**真模型**跑一轮 workflow 再点开验收（只做到装机 + 起服 + 真 bundle 载入；呈现层用录制 fixture 在真浏览器读）。
- **`NOT_RUN`**：Firefox / Safari、暗色主题。
- 未碰 live `~/.dsh`、未重启 3080；scratch `.tmp/w5-accept-redo/` 收尾由主代理删；本目录只留可复核的读数、截图与 harness 脚本，无 token、无凭据。
