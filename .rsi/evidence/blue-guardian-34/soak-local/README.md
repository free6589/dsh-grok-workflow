# 蓝队 fix/blue-guardian-34 · 隔离区门禁 + 本机真机 soak 证据

- 日期：2026-11-29（Asia/Singapore）· 级别：**CONFIRMED**（源码 + 隔离区门禁 + fork profile 真机 Chromium 实测）
- 被测提交：`fix/blue-guardian-34` 头 `b4fce99`（基线 v0.13.64 `66fd083`）
- 验证方式：`dsh-grok-workflow` 隔离区门禁 + fork 本机 web profile 真机（Playwright）。**不合并、不 push。**
- 与分支自带 `../REPORT.md` 的关系：那份把「fork-profile 真机点开」记为 `NOT_RUN`（当时用户叫停碰 SSH/phone/harness）。
  本次在**只读克隆 + 独立 DSH_HOME/HOME + 新端口**下补做该项，未碰线上 `~/.dsh`、未重启 3080/3081。

## 0. 一句话结论

**能合。** 门禁全绿（typecheck / lint / 拼装一致 / 308 测试全过），真机三档（1440/768/390）+ 点开展详情全过：
整页不再铺蓝闪（蓝色填充块 8×8 锁在 14px 小方块内，视口占比 ≤2e-4）、右上角小方块正常、点开详情整行展开含 Guardian 四块、
详情默认收起故底部无常驻大块。同法注入旧的 `position:static` 立即把填充块放大到 1149×209（≈整块面板 / 视口 18.5%）复现蓝闪，
证明该量测确实能捕捉此回归（非空过）。按要求**不合并不 push**，交 lead 决定。

## 1. 门禁（隔离区：`git archive b4fce99` → `mktemp -d`，逐字命令 + 结果，见 `gate/`）

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 拼装一致 | `npm run build`（`tsc -p tsconfig.build.json` + `assemble-client.mjs` + `build-client.mjs`），再 `diff -r lib <committed lib 快照>` 与 `cmp src/client/index.js lib/client.js` | **DIFF 空**（committed `lib/` == 由 committed `src/` 构建所得）；`cmp` 一致（EXIT 0） |
| 类型 | `tsc -p tsconfig.json --noEmit` | **EXIT 0** |
| Lint | `oxlint src test --ignore-pattern 'src/client/*.js'` | **14 warnings / 0 errors，EXIT 0**（与基线一致，均既有） |
| 相关 spec | `vitest run test/client.spec.ts test/progress-panel.spec.ts test/progress-tab.spec.ts test/progress.spec.ts` | **4 files / 308 tests passed，EXIT 0** |

- 构建产物指纹：`lib/client.js` sha256 `8f4e0a41…7fac6`（重建 == 提交版本 == 装入 fork 的版本，三者一致）；包版本 `0.13.64`。
- 隔离：源码树解到 `mktemp -d`（`/tmp/bg34.*`），`node_modules` 以符号链接复用主检出（与 `verify-lib.mjs` 同法），不改主树。

## 2. 真机 soak rig（fork profile，全部随证据存放于 `rig/`）

| 步 | 做法 | 关键事实 |
| --- | --- | --- |
| 克隆 profile | `scripts/clone-profile.mjs --src ~/.dsh/profiles/web --home <scratch>/dsh-home --name web-soak` | 只读克隆；`parity 5/5` 字节一致；链接重定位 3 个（源本就有 1 个悬空，被继承）；14 个声明依赖 **0 未解析**；按设计脱敏 1 行凭据（`cordis.patch.yml`，不落值） |
| overlay | `rig/overlay.yml`（由 full-escape `soak-rig-gen-overlay.mjs` 生成） | provider `soak-live` → `http://127.0.0.1:18088/openai/v1`，`apiKeyEnv: BIFROST_VIRTUAL_KEY`（进程环境注入，**值从不打印**）；模型 **`agent2api/deepseek-v4.1-flash`**；`workflow-ptc: spawn` 开；`grok-workflow` 行全部 role + guardian 均用该模型 |
| 装构建 | 把 `git archive` 构建的 `lib/` + `package.json` 覆盖到 fork 的 `node_modules/dsh-grok-workflow` | 装入 `lib/client.js` sha256 == 构建 sha256（`8f4e0a41…`），即真机测的正是蓝队构建 |
| 启动 | `rig/boot.sh`：`DSH_HOME=<scratch>/dsh-home`、`HOME=<scratch>/home`、端口 **3199**（硬避 3080/3081），`dsh --profile web-soak --patch overlay.yml --port 3199 --no-open` | `keyPresent=true`；trust token 写 0600 文件不打印 |
| 驱动 | Python Playwright **1.65.1** + Chromium **155.0.8059.84**（`executable_path=/usr/bin/chromium`，headless） | `rig/drive3.py` 打开真实 GUI → 新会话 → `/grok on` → 提示模型实际调用 `grok_workflow` 工具 → 打开「进度」Tab → 量测+截图 |

**真实工作流证据（非模拟）**：模型实际发起了一次 `grok_workflow` 运行「任务团队 · 1 个任务」，会话事件含
`plugin:grok-workflow/progress/run-start`、`guardian-start`、`agent-start`×2、`agent-end`；截图时可见 起点→规划→任务1·撰写并自核验150字说明→执行→检查→汇总→验收→终点，子会话在 `wait_agent`/`list_agents`（工作流仍在跑）。

## 3. 真机量测结果（`soak-readings.json`；蓝闪触发态 = running 蓝色填充 `rgb(65,118,230)`）

| 视口 | 小方块 corner | 填充 fill | 填充面积 | 填充/视口 | 填充在小方块内 | corner CSS | 详情默认 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1440×900 | (1415,94,14,14) | (1418,97,**8,8**) | **64** | **4.9e-05** | 是 | relative / overflow:hidden | hidden |
| 768×900 | (743,94,14,14) | (746,97,8,8) | **64** | **9.3e-05** | 是 | relative / overflow:hidden | hidden |
| 390×820 | (365,94,14,14) | (368,97,8,8) | **64** | **0.0002** | 是 | relative / overflow:hidden | hidden |

- 填充 CSS：`position:absolute; inset:2px`；父 `.gw-progress-corner` `position:relative; overflow:hidden`（=蓝队修复值）。
  填充块恒为 8×8（64px），锁在 14px 小方块内 → **整页不再铺蓝闪**。
- 小方块位置：三档 `cornerAtTopRight=true`（右上角），非底部常驻大块。
- 详情：默认 `hidden`（三档 `detailsHidden=true`，`detailsRect` 0）→ 底部无常驻大块；
  点开时 `aria-expanded=true`、`hidden=false`、`detailsRect` 宽 **1145**（1440 下整行，页面 1440），Guardian **4** 块
  （「Guardian 监控/监控中」「子任务存活判断预算 1200 秒」「0 条处置记录」「暂无处置记录」）；再点收起 `hidden=true`。

截图（`shots/`）：
- `fixed-1440-running.png` / `fixed-1440-running-full.png` —— 整页无蓝色覆盖，仅右上角小蓝方块（running 态）
- `fixed-1440-details-open-running.png` —— 点开详情整行展开 + Guardian 四块
- `fixed-768-running.png` / `fixed-390-running.png` —— 窄屏同结论，底部无大块
- `fixed-1440-details-open-final.png` —— 终态点开详情

## 4. 反事实（证明量测能捕捉回归，`counterfactual.json` + `shots/counterfactual-old-static-BUG.png`）

在同一真实页面（真实运行的进度板、running 态）注入旧的 `.gw-progress-corner{position:static;overflow:visible}`：

| | corner 位置 | fill rect | fill 面积 | 视口占比 |
| --- | --- | --- | --- | --- |
| 修复态（相对+裁剪） | relative | (1418,97,8,8) | **64** | ~0 |
| 旧态（static，注入） | static | (282,78,**1149,209**) | **240141** | **0.1853（≈18.5%）** |
| 移除注入后 | relative | (1418,97,8,8) | 64 | ~0 |

旧态填充块膨胀到约等于整块进度面板、覆盖大半个页面（= 用户看到的「整页蓝闪」），移除立即恢复 8×8。
**同一量测对旧代码报 bug、对新代码报 64px → 本验收不是空过。**

## 5. 隔离与收尾（CONFIRMED）

- 线上 3080：`curl` 返回 **401**（活实例，未被我触碰）。
- 线上 profile 未写：`find ~/.dsh/profiles -newermt '2026-11-29 00:05' -type f` → **空**。
- 独立实例端口 **3199**，收尾已释放（`ss` 无监听）；scratch 目录已删；浏览器已关。
- 主检出 `git status --short` 仅本证据目录（`.rsi/evidence/blue-guardian-34/soak-local/`），无 `.log/.tgz/.tmp` 等残留。
- 模型路由：模型 id 精确为 **`agent2api/deepseek-v4.1-flash`**；经本机网关 `127.0.0.1:18088`（`BIFROST_VIRTUAL_KEY` 在进程环境，值不落任何文件/日志）
  调用——直连 `agent2api` 端点（`100.111.111.11:3065`）需另一把 `AGENT2API_API_KEY`（不在本机环境、探测 401），本机网关是机器常规路由且模型 id 一致。

## 6. 缺口（如实）

1. 截图时工作流处于 **running**（子会话仍在 `wait_agent`），未等到 done。本修复是纯 CSS、几何与状态无关，
   running（蓝色态，恰是蓝闪触发态）下量测最直接；done 态同规则，不影响结论。
2. 未做「旧代码真机回归」的独立基线实例；反事实用同页 css 注入达成等价证明（见 §4），更省且可重复。
3. 真机用 headless Chromium（非带界面的桌面浏览器），布局/`getBoundingClientRect` 与视觉截图均取自真实 Chromium 渲染管线。
