# 守卫改成右上角无圆角正方形状态灯 · 证据（`fix/guardian-square-36`）

- 日期：2026-11-29 · 级别：CONFIRMED（源码 + 真实 Chromium 实测 + 全套门禁）
- 分支：`fix/guardian-square-36`，从 `main` 尖端 `d1ff68e` 开出，**未合 main、未 push**
- 提交：`2c86bde` `fix(guardian-square-36): the Guardian is one right-angled square in the header's top right`
- 用户原话（`.rsi/evidence/pending-requirements-2026-11-29.md` §1）：右上角一个正方形（直角、无圆角），
  里面用状态灯或颜色表示守卫状态；不要弹窗，点开也不弹小块；底部不撑大长条、不压任务卡；白底保持，颜色只待在正方形里。

## 1. 改了什么（只动浏览器包 + 相应用例与文案）

| # | 改动 | 为什么 |
| --- | --- | --- |
| 1 | `src/client/progress-tab.js`：删掉 `.gw-progress-corner` / `-corner-fill`（7 条）与 `.gw-progress-details`（2 条）样式；删掉守卫四块瓦片的 20 条样式（`-guardian-blocks/-block/-list/-empty/-finding-*`） | 这套是「点开弹一块」的旧结构，用户已作废（弹窗作废） |
| 2 | 新增 4 条样式：`.gw-progress-guardian` = `width/height: 14px`、`border: 0`、**`border-radius: 0`**、`background: var(--dsw-alias-state-idle-primary)`；`[data-state="active"]` 绿（success token，呼吸动画）、`finished` 绿、`cancelled` 琥珀 | 直角正方形，颜色是方块自己的背景，不向页面混色 |
| 3 | `ProgressGuardianPanel`（`aside` + 四块瓦片）→ `ProgressGuardianLight`：一个 `span.gw-progress-guardian[data-gw-progress-guardian][data-state][role="status"]`，无文字、无 `onClick`、无 `tabIndex`；`aria-label` = `Guardian 监控 · <状态词>`，`title` 里带存活预算秒数与处置条数 | 状态灯是标记而不是控件：没有任何东西可以点开 |
| 4 | 页头：删掉角标 `button` 与 `details` 包装（`data-gw-progress-details`）以及 `detailsOpen` 状态；正方形排在 `run 名 + 五态胶囊` 之后、两条 meta 句之前；两条 meta 句（`data-gw-progress-line` / `-count`）**恢复为常显** | 不点也不藏；页面第一屏仍然说清「第几步」和「图上几个任务」，且不新增高度 |
| 5 | 减少动画的媒体查询：`.gw-progress-corner-fill[data-state="running"]` → `.gw-progress-guardian[data-state="active"]` | 旧选择器随旧结构退场 |
| 6 | `src/client/i18n.js`：删掉 `progress.badge.details.show/hide`（中英各 2 行） | 角标已不存在，这两条是死文案；`progress.guardian.*` 全部保留（状态词、预算、条数仍在用） |
| 7 | `test/client.spec.ts`：旧的两块用例（角标 describe、侧栏 describe）与两条页面顺序/瓦片用例改写为「正方形」口径；`ships lib/client.js byte-identical to the source` 等其余断言未放宽 | 断言跟着新结构走，**不是**放宽：新增了「无 onClick / 无 tabIndex / radius 0 / border 0 / 无 color-mix / 无 position:absolute / 无 details 与瓦片 / 无守卫时不画」 |

重建产物：`src/client/index.js`（fragments 拼装，`assemble-client.mjs` 校验 440297 字节）与 `lib/client.js`（`npm run build`，448254 字节）。

## 2. 验收对照（真实 Chromium headless + 真实 shipped bundle + 真实 CSS）

复现：`render/render.mjs`（测试同款 stub React 渲染真实页头 → 静态 HTML + shipped CSS + 自测量脚本），
再 `chromium --headless=new --dump-dom` 读回 `<pre id="out">` 的 JSON。四张页面（有守卫 / 无守卫 / 取消 / 未启用超时监控）
× 视口 1440 / 760（另加一档窄屏，Chromium 把请求的 420 钳到 **500**，照实记）。原始读数：`render/readings.json`。

| 项 | 1440 | 760 | 500 |
| --- | --- | --- | --- |
| 正方形 rect（x, y, w, h） | **1422, 18, 14, 14** | 742, 18, 14, 14 | 482, 18, 14, 14 |
| 距页面右边缘 / 距页面顶 | **4 px / 18 px** | 4 / 18 | 4 / 18 |
| 计算样式 | `border-radius: 0px`、`border: 0px none`、`position: static` | 同左 | 同左 |
| 背景色（active） | **rgb(21, 128, 61)**（success token，实心） | 同左 | 同左 |
| 背景色（cancelled / disarmed） | rgb(180, 83, 9) / rgb(195, 201, 210) | — | — |
| 与五态胶囊重叠面积 | **0** | 0 | 0 |
| 与任务卡（9 张）重叠 | **[]（无一张相交）** | [] | [] |
| 页头高度（有守卫 / 无守卫） | **94 px / 94 px** | 94 / 94 | 94 / — |
| `[data-gw-progress-details]` / 瓦片数量 | **0 / 0** | 0 / 0 | 0 / 0 |
| 有守卫时正方形数量 / 无守卫时 | 1 / **0** | 1 / 0 | 1 / — |
| 点一下之后：页高、卡片数、瓦片数 | **1057 → 1057、9 → 9、0 → 0（`clickChanged: false`）** | 同左 | 同左 |
| 页面底色 / 方块外四点取色 | 容器 `rgba(0,0,0,0)`、body `rgb(255,255,255)`；上下左右各 2 px 处命中 `.gw-progress-bar`、背景 `rgba(0,0,0,0)`（**无绿色渗出**） | 同左 | 同左 |
| `scrollWidth == clientWidth` | 1440 = 1440 | 760 = 760 | 500 = 500 |

对照读法：

- **右上角、直角、正方形**：14×14、`border-radius: 0px`、右边距 4 px、在页头里（`squareInHeader: true`），见截图 `shots/header-1440.png`
  与 8 倍放大 `shots/square-zoom.png`（实心绿方块，无边框、无圆角、无内白芯）。
- **不弹窗**：DOM 里已经没有 details 包装与四块瓦片；`sq.click()` 之后页高、卡片数、瓦片数一字未变。
- **不压任务**：任务卡从 y=108 开始（页头底 94），方块底 32，与**任何一张卡**相交面积为 0；有/无守卫的页头高度都是 94 px
  （说明方块本身没有把任何东西挤下去）。
- **白底保持颜色、不出格**：方块背景是实心语义 token（alpha = 1），容器与 body 仍是白/透明；方块四边外侧 2 px 处取到的都是页头的透明底。
- **无守卫不画**：`guardian.started !== true` 时页面上没有这个正方形（1440 / 760 各一次）。

## 3. 门禁（逐字命令 + 结果）

```text
node scripts/assemble-client.mjs                 # EXIT 0；440297 bytes → src/client/index.js
npm run build                                    # EXIT 0；lib/client.js 448254 bytes
npx tsc -p tsconfig.json --noEmit                # EXIT 0（无诊断输出）
npm run lint                                     # EXIT 0；Found 14 warnings and 0 errors（219 files，与基线同数）
npx vitest run test/client.spec.ts               # 1 file passed / 158 tests passed
npx vitest run test/client.spec.ts test/progress-panel.spec.ts \
  test/progress-connector.spec.ts test/progress-tab.spec.ts   # 4 files / 316 tests passed
npm test                                         # EXIT 0；Test Files 125 passed (125) · Tests 2215 passed (2215) · 167.57s
npm run verify:lib   （在提交 2c86bde 上跑）      # EXIT 0；lib/ at 2c86bde is the build of src/ at 2c86bde (345 files, byte-identical)
```

`verify:lib` 是在**提交之后**跑的，所以它比的是这颗提交自己的 src 与 lib（提交前跑等于自证）。

## 4. 没做 / 边界（照实记）

- **`NOT_RUN`：隔离档案里的真机 soak**（本块只有真实 Chromium + 真实构建产物的矩形读数，**没有** fork live 档案装包跑一轮）。
  live `~/.dsh`、`profiles`、3080 实例全程没碰。
- **`NOT_RUN`：Firefox / Safari**；**`NOT_RUN`：暗色主题**（方块用的是语义 token `--dsw-alias-state-*`，暗色下应随主题走，
  但这一条只是 `HYPOTHESIS`，没量）。
- **窄屏 420 px 没量到**：Chromium 无头窗口把 420 钳成 500，500 档的读数成立（方块仍在右边缘、无横向滚动），420 未测。
- 工作区里的 `src/records.ts` 改动**不是本块的**（另一块在同一个工作区里做「外部子代理出图」），本提交没有包含它。
