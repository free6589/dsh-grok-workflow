# duty-roster — 没跑插件的会话只画值班表（fix/bg-only-38）

要求 §10（2026-11-29 用户报，session 22444718-88a9-4e92-8136-814f2f449d9c）：没用插件的会话，
进度页却画出起点/规划/汇总/验收/终点全套骨架，还报「第 5 步共 7 步」「图上 0 个任务」「未通过」——
全是编的。修法：没跑插件→骨架一处不画，改画值班表；跑过插件→完整流程一字不变。

## 1. 落地（本提交内容）

| 文件 | 作用 |
| --- | --- |
| `src/client/progress-tab.js` | `progressRunIsDutyRoster`（运行 id 以 `external:` 开头＝外来独立运行，镜像 `src/external.ts` 的 `EXTERNAL_RUN_PREFIX`）+ `progressDutyState`（只有三态：开着=在干、完成=干完、其余收场=没过）+ `progressDutyRoster`（跨全部独立运行、按开跑时刻排序）+ `ProgressDutyRow/ProgressDutyRoster` 渲染 + roster CSS。`ProgressView` 命中独立运行时整页只渲染 roster：不画 pnode 图、步数句、验收三格、stuck 行、裁定，`derivePanelGraph` 压根不跑。 |
| `src/client/i18n.js` | 中英六词：`progress.roster.title/doing/done/failed/row/empty`（值班表/在干/干完/没过/外部子代理/现在没人值班）。 |
| `src/client/index.js`、`lib/client.js` | 九段 fragment 重组后的整包；`lib/client.js` 与 `src/client/index.js` 字节一致（484678 B，`bundle-sizes.txt`）。 |
| `test/duty-roster.spec.ts`（新） | 两侧钉子：没跑插件侧用真实形状 fixture 钉「三行三态、逐字页面文本、十条骨架钩子全零、十个禁词全不出现、行点开看图与子会话」；跑过插件侧用真实录得流钉「七卡、步数句、三格一字不变」。另钉前缀常量与 `src/external.ts` 一致。 |
| `test/fixtures/bg-only-38-external-only-events.json`（新） | 真实形状样本：三个 `external:` 独立运行、各一个外来子代理，收场分别 completed / failed / 未收（按 §10 样本形状构造）。 |

## 2. 验收对照

| 验收条 | 证据 |
| --- | --- |
| 没跑插件的会话不画骨架、只画值班表（三态、行点开可看） | `test/duty-roster.spec.ts`：「draws one row per foreign child, in the three states only」「draws no workflow skeleton」十条钩子（pnode/graph/figure/line/count/accept-grid/stuck/chip/dock/bar）全 0，禁词（起点/规划/汇总/验收/终点/第 N 步/图上/未通过/卡在）全不出现；「opens a row onto its pictures and its own session」真点击开出图条与子会话跳转。 |
| 插件跑过的会话完整流程不变，真实样本两侧钉住 | 同 spec 末组：`panel-fixes-37-real-events.json`（真实录得流）钉七卡 kind/state/current 全表、步数句「第 3 步，共 7 步（7 层流程） · 还剩约 1 分 30 秒」、三格 ledger/isolated/human 状态。 |
| typecheck+lint+相关 spec 全绿 | 独立值班表树（HEAD+本块，见 §3）：`typecheck.out` EXIT=0、`lint.out` 15 warnings / 0 errors、`targeted-specs.out` 6 文件 355 例全绿 EXIT=0。共享树（含家规等在途块）：`typecheck-worktree.out` EXIT=0、`lint-worktree.out` 0 errors、`targeted-specs-worktree.out` 448/449——唯一失败为 `test/team-engine.spec.ts` 的**未提交**钉子（dedup 域，测已提交引擎代码，与本块纯客户端改动无交集）。 |
| 单独提交 | 见 §3：共享树同时有家规块在途，本提交用临时 index 只装值班表片段，家规片段原样留在树里归其块提交。 |

## 3. 共享树的拆分提交（照实记）

本 checkout 同时有另外两块在途：家规（house-rules.ts、violation 全链路，另块提交）与 §11
（重跑变蓝/实时刷新，另块提交）。值班表与家规在 `src/client/progress-tab.js`、
`src/client/i18n.js`（及其整包 `index.js`/`lib/client.js`）里交织。做法：

- 在 `.tmp/duty-land`（HEAD 的 git archive + node_modules 软链）里，从并集 fragment
  逐字剥掉全部家规片段（剥除脚本每处断言恰好命中一次），得到只含值班表的三个 client
  文件，重组整包并 `npm run build`（assemble 逐字节复核通过）。
- 门禁在两棵树上各跑一遍（§2），提交用临时 GIT_INDEX_FILE + `commit-tree` +
  带旧值护栏的 `update-ref`，不触碰共享 index。
- 提交后树里剩下的 client diff 就是家规片段，家规块 `git add` 剩余 diff 即可。

## 4. 已知边界（照实记）

- 值班表行不承载插件裁定语言（未通过/验收格）——按需求原话「没进考场不判」；没过的
  外来子代理只说「没过」，不亮黄格裁定。
- fixture 是按 §10 截图描述与 `src/external.ts` 真实写行形状构造的样本（三个独立运行、
  三种收场），不是 session-22444718 的原始事件导出；原始会话事件未在证据里留存。
- 本树 team-engine 的红钉子（未提交，dedup 域）未修——不属本块，留给其归属块。
