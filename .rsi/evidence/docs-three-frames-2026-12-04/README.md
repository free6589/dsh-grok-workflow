# 文档轮：五盏灯与三格对齐（`refactor/issue-86/docs-three-frames`，2026-12-04）

- 级别：`CONFIRMED`（源码 + 两本字典 + 全仓 grep + 门禁实跑）
- 起点：`main` = `4c7e7082`（PR #95 的 merge commit），本分支从它开出
- 范围：只改文档（`docs/knowledge/**`、本证据目录）；`src/**`、`lib/**`、`test/**` 零改动

## 1. 代码说什么是真的（`CONFIRMED`）

| 事实 | 怎么读到的 |
| --- | --- |
| 验收是三格，顺序 `ledger → isolated → human` | `src/client/progress-tab.js:1438` `PANEL_CHECK_KEYS`；`src/client/index.js:4487` 同值 |
| 账面格折三源（检查腿 + 复核腿 + 对账行） | `src/client/progress-tab.js` `panelChecks()`：`ledger` 拼两条腿的 `progressFlowLegOf` 行与 `PANEL_CHECK_SCREENS.ledger` |
| 真机格 failed 硬压验收 | 同文件 `derivePanelGraph()`：`failedFrame` → `acceptState = 'failed'`；`completed` 但有开口格 → `pending` / `doing` |
| 字典只剩三颗验收键 | `src/client/i18n.js:151-153`（英）与 `:451-453`（中）`progress.verify.isolated/human/ledger`；`verify.machine` / `verify.model` 已无 |
| 那排小方块叫 `rings` | `src/client/i18n.js:180` `progress.panel.rings` = `Three steps`；`:478` = `三步`；`panel.steps` / `legend.steps` 已无 |
| 三格标题与图例 | `progress.panel.checks` = `Three checks` / `三验`；`progress.panel.legend.checks` = `Three dots: ledger / real-machine / user-perspective checks` / `三点：三验，账面验·真机验·用户视角验` |
| 每格的 DOM 钩子 | `src/client/progress-tab.js` `data-gw-progress-accept-grid`（渲染处） |

## 2. 全仓逐处核对与处置

全仓 grep 的词面：`五验`、`五盏`、`verify.machine`、`verify.model`、`panel.steps`、`legend.steps`。
范围是**跟踪在册的 markdown**（`git ls-files '*.md'`，不含 `.tmp/` 里别的会话的 worktree 副本，也不含本证据目录自己）。

- `grep-before.txt`：起点 `4c7e7082` 上的命中，**38 行 / 11 个文件**。
- `grep-after.txt`：改完之后的命中，**50 行 / 11 个文件**——多出来的 12 行是这一轮新写的记录本身在引用旧词
  （D-188、§30、`[Unreleased]` 订正条、三份记忆的新条目），不是漏改。

两个文件逐条对应下面两张表。

### 2.1 改成现状的（活文档 / 契约）

| 文件 | 处 | 改法 |
| --- | --- | --- |
| `docs/knowledge/DESIGN-progress-tab.md` §26 标题 | 1 | 标题注明 §26.3 由 §27、§26.4 由 §30 取代 |
| 同 §26 引言 | 1 | 「现在的模型与契约」改为「2026-11-26 当时的模型」，并写明两处已被换掉 |
| 同 §26.1 表（验收行） | 1 | 「五盏验」→ 三格（§30，当时是五盏验） |
| 同 §26.2 表（`checks` 行） | 1 | 「五盏（§26.4）」→ 三格，顺序 `ledger → isolated → human`（§30） |
| 同 §26.4 标题与首段 | 2 | 标题标「2026-11-26 的旧口径，已由 §30 取代」，加一段指向 §30 并说明 `machine`/`model` 已删 |
| 同 §26.5 装饰那条 | 1 | 「六环、五验」→「任务卡那排小方块、验收三格（当时是六环、五验）」 |
| 同 §26.8 键表 | 3 | 表按现状写：`progress.step.*` 三条、`progress.verify.ledger/.isolated/.human`、`panel.rings`/`panel.checks` = 三步/三验；加一条说明两批旧键已退场、在 `REDESIGN_DELETED` 里 |
| 同 §26.9 验证指针 | 2 | 「六环、五验」改为「任务卡那排方块、验收格（当时数的是六环与五验）」；真机读数那行的「5 盏验」加注「2026-11-26 的读数，之后是三格」 |
| 同 §27 引言 | 1 | 「其余 §26 仍然成立：七层、五验…」→ 七层、文本是结构、边、验收三格见 §30 |
| 同 §27.1 表（去哪儿了） | 1 | 「验收盒的五验不变」→「三格（§30）不变」 |
| 同 §27.1 装饰那条 | 1 | 悬停键 `progress.panel.steps` → `progress.panel.rings` |
| 同 §27.4 字典那条 | 2 | 写明这一块当时把键改名成 `steps`，2026-11-29 又收回 `rings`；`panel.steps`/`legend.steps` 已删 |
| 同 §30（新增） | 新节 | 三格的当前契约：三格定义、折叠规则、真机硬闸、DOM 钩子、退场键、断言落点、`NOT_RUN` |
| `docs/knowledge/DECISIONS.md` D-175 | 1 | 加 `Status:` 行：六环由 D-182 取代、五验由 D-188 取代，其余仍成立（原文不动） |
| `docs/knowledge/DECISIONS.md` D-188（新增） | 新条 | 三格的裁决、理由、否决的三种替代、取代关系、证据 |
| `CHANGELOG.md` `[Unreleased]`（新增一条） | 新条 | 0.13.66 的说明写着「验收仍带五验」，而那个 tag 装出来的是三格（`git show v0.13.66:src/client/progress-tab.js` 读到 `PANEL_CHECK_KEYS = ['ledger','isolated','human']`，`i18n.js` 里 `progress.verify.machine` 计数 0）；已发布的旧句原样留着，新条目说明它不描述 0.13.66 装出来的页面 |

### 2.2 原样保留的（记录，不是现状）

| 文件 | 为什么不改 |
| --- | --- |
| `CHANGELOG.md` 里 0.13.54 / 0.13.66 两节的三处原文 | 已发布版本的发布说明；0.13.66 那句的订正走 `[Unreleased]` 的新条目（见 §2.1），不改旧行 |
| `.rsi/evidence{/task-fork-2026-11-26,tasklights-36,screen-reader-walk,legend-fallback-2026-11-27}` | 各自日期的一次性证据快照；改读数就是造假 |
| `docs/knowledge/STATE.md` / `HANDOFF.md` / `VALIDATION.md` 里带日期的条目 | 记的是各自日期的事实（2026-11-26 / 27 的页面确实带五盏验）；本轮在最前面另起一条记现状 |
| `docs/knowledge/DECISIONS.md` D-175 正文 | 决策当时的事实；用 `Status:` 行与 D-188 标出取代关系，不改原文 |

这条界线与仓库既有做法一致：`test/progress-tab.spec.ts` 的文档守卫把 §13/§14/§15 当历史段排除，
理由写的是「不改写测量」；本轮同样只改活口径，记录留原文。

## 3. 门禁（本树实跑，`CONFIRMED`）

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 类型 | `TMPDIR=$PWD/.tmp npm run typecheck` | `TYPECHECK_EXIT=0`（`typecheck.txt`） |
| Lint | `TMPDIR=$PWD/.tmp npm run lint` | `Found 0 warnings and 0 errors.`（243 文件 / 96 规则），`LINT_EXIT=0`（`lint.txt`） |
| 相关 spec | `TMPDIR=$PWD/.tmp npx vitest run` docs-version / docs-architecture-version / docs-config-keys / i18n-parity / progress-tab / progress-panel / progress-panel-model / progress-connector / client | `9 files / 407 passed`，`SPECS_EXIT=0`（`specs.txt`） |

整仓 `npm run ci` 与真机 soak 是 `NOT_RUN`：本轮只动文档，按 `AGENTS.md` §12 把全量门禁留给发版/合并轮；
远端 CI 在 PR 上跑（Node 22 + 24）。
