# PR #52 代码审查判定书

- 仓库：`https://github.com/free6589/dsh-grok-workflow.git`（`origin`，远端核对于 `git-facts.log` §remote）
- PR：**#52** `fix(progress): preserve active foreign-child rows at capacity`
- 作者：`free6589`　状态：`OPEN`　草稿：否
- 基线 `main`：`55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e`（= `baseRefOid`）
- PR 头：`ccabe66acc9b6cf14049d2945793d1701135c478`（= `headRefOid`，`git rev-parse pr52` 读回一致）
- 审查时间：2026-11-30T00:40–00:47 +08:00
- 审查模型：`roles.worker`（agent2api/deepseek-v4.1-flash）

---

## 一、结论

**需改（changes requested）。**

代码本身经实测正确、门禁全绿、与 `main` 无冲突，技术上可以合；但**缺少仓库自己规定的 `CHANGELOG.md` `[Unreleased]` 双语条目**（见 §五 阻断项 B1），合入前须补。这不是风格偏好，是 `docs/RELEASING.md:31` 与 `AGENTS.md` §7 明文要求的发版前置条件，且近三个修复提交（`2c2e145`、`f9ab6ef`、`4588692`）全部照办。

除 B1 外没有发现正确性缺陷，没有安全、越界、破坏性操作。

---

## 二、逐文件改动点（共 5 文件，+127 −6）

改动文件清单与每处关键逻辑变化，均可在 `pr-52.diff` 回指。

### 1. `src/external.ts`（+48 −2）— 唯一的源码改动

| 位置（PR 头行号） | 变化 | 判定 |
|---|---|---|
| `:320-322` 新增 `childCanBeRetired()` | `return child.closed \|\| (child.settled && !child.synthetic)`。把「可退休」定义成「已关闭，或已终局且不是本层自己开的那条」 | 正确 |
| `:340-341` | 新增 `retiredChildren: Set<string>` 与 `retiredChildOrder: string[]` | 正确 |
| `:388-396` 新增 `rememberRetiredChild()` | 退休即记账；`while (retiredChildOrder.length > EXTERNAL_CHILD_LIMIT * 8)` 做 FIFO 淘汰，`EXTERNAL_CHILD_LIMIT = 32`（`:75`）→ 上界 256 条 | 正确，内存有界 |
| `:403-414` 新增 `reserveChildSlot()` | ①已跟踪→放行；②已退休→拒绝；③未满 32→放行；④已满→**只**淘汰可退休行（`childCanBeRetired` 为真），淘汰后记账并放行；⑤全在飞→拒绝 | 正确，这是本 PR 的核心 |
| `:499-502` `openChild()` 开头加闸 | 预留不到槽位就 `warnOnce('external-child-capacity', …)` 并 `return undefined`；**在 `sessionOf`/`append` 之前**，所以被拒的子代理不会留下半截行 | 正确 |
| `:531` | `rememberBounded(children, …)` → `children.set(childId, child)`。因为槽位已由 `reserveChildSlot` 保证，容量上界（`children.size ≤ 32`）不变 | 正确 |
| `:594` | 事件入口判据 `isClaimed(sessionId)` → `isClaimed(sessionId) \|\| retiredChildren.has(sessionId)`。这是修「迟到的 `turn/end` 把老行复活成第二行」的那一刀 | 正确 |
| `:626` `disposed()` | 会话被销毁时 `rememberRetiredChild(childId)` | 正确 |
| `:656-657` disposer | 清理时一并清空 `retiredChildren` / `retiredChildOrder`，插件卸载不留状态 | 正确 |

**修的是什么**：旧实现用 `rememberBounded` 无条件淘汰最老条目（旧 `src/external.ts:306-317` 的 `while (map.size >= limit)`）。在飞的行被淘汰后，它的 `turn/end` 再来时被当成新子代理，于是第二条 `agent-start` 落进日志，原来的行永远不终局——进度页上就是一条重复/卡死的行。新实现让在飞的行霸住槽位，满了就拒绝新来的，等有人终局再放。

### 2. `test/external.spec.ts`（+30 −0）

- `:21` 从 `../src/external.js` 补 `EXTERNAL_CHILD_LIMIT`；
- `:26` 从 `../src/records.js` 补 `PROGRESS_AGENT_END`；
- `:266-289` 新增回归用例 `keeps active child rows tracked at the limit and only admits an overflow child after a slot frees`：先开 1 个 `child-active-first`，再灌满 `EXTERNAL_CHILD_LIMIT` 个在飞子代理，然后放一个溢出子代理；`first` 的 `turn/end` 释放槽位；最后断言 `first` 的 `agent-start` 恰好 1 条、`agent-end` 恰好 1 条、溢出子代理的 `agent-start` 恰好 1 条。

该用例**真能抓住这个 bug**，见 §四 的红灯证明（不是写个恒绿断言交差）。

### 3. `lib/external.js`（+51 −2）、`lib/external.d.ts.map`、`lib/external.js.map`

`src/external.ts` 的构建产物（本仓库 `lib/` 入库，`AGENTS.md` §7 要求 Release 校验「committed `lib/` artifacts」）。产物与源码是否同步**已实测**：`npm run verify:lib` → `lib/ at ccabe66 is the build of src/ at ccabe66 (357 files, byte-identical)`，`VERIFY_LIB_EXIT=0`（`verify-lib.log`）。

---

## 三、门禁执行记录（隔离区实跑）

**环境**：`mktemp -d` 建的一次性目录 `<repo>/.tmp/pr-review-52-ZXIc7S/repo`，`git clone` 后 `git fetch origin pull/52/head:pr52` + `git checkout pr52`；Node `v26.8.1`、npm `11.19.0`；`npm ci --no-audit --no-fund` 成功（86 包，`NPM_CI_EXIT=0`，见 `npm-ci.log`）。工作树在 PR 头，`git status --short` 干净。

| 项目 | 确切命令 | 结果 | 原始日志 |
|---|---|---|---|
| 依赖安装 | `timeout 600 npm ci --no-audit --no-fund` | **PASS**（exit 0） | `npm-ci.log` |
| 类型检查 | `timeout 120 npx tsc -p tsconfig.json --noEmit` | **PASS**（`TYPECHECK_EXIT=0`，零诊断） | `typecheck.log` |
| Lint | `timeout 120 npm run lint` | **PASS**（`Found 16 warnings and 0 errors`，`LINT_EXIT=0`） | `lint.log` |
| 改动相关 spec（3 个） | `timeout 120 npx vitest run test/external.spec.ts test/duty-roster.spec.ts test/progress-panel.spec.ts` | **PASS**（`Test Files 3 passed (3)`、`Tests 92 passed (92)`，`RELATED_SPECS_EXIT=0`） | `spec-related.log` |
| 单独复跑被改 spec | `timeout 120 npx vitest run test/external.spec.ts` | **PASS**（`19 passed (19)`，`SPEC_EXIT=0`） | `spec-external.log` |
| `lib/` 产物一致性 | `timeout 120 npm run verify:lib` | **PASS**（357 文件逐字节一致，`VERIFY_LIB_EXIT=0`） | `verify-lib.log` |
| 全量 `npm test`（含 build） | `npm run test` | **NOT_RUN**（本地按 `AGENTS.md` §12「块内只跑 typecheck + lint + 改到的 spec」；全量由远端 CI 承担，见 §六，Node 22/24 双绿） | — |
| 实机 soak / e2e | `npm run test:e2e` | **NOT_RUN**（本任务只审查判定，不做实机验证；且按约束不碰线上实例） | — |

Lint 的 16 条 warning **无一落在本 PR 改动的文件里**（`grep -n "external\.\(ts\|spec\.ts\)" lint.log` 无匹配），全部是 `src/team-engine.ts`、`src/redact.ts`、`src/index.ts` 与若干 `test/*.spec.ts` 的存量告警，与本 PR 无关。

---

## 四、回归证明（红灯 → 绿灯）

只证明「新测试通过」不算数，还得证明它在修复前**会失败**，否则可能是恒绿断言。

做法：在隔离区把 `src/external.ts` 退回 `origin/main`（修复前），保留 PR 版本的测试，再跑同一 spec。

```
$ git checkout origin/main -- src/external.ts
$ timeout 120 npx vitest run test/external.spec.ts
 FAIL  test/external.spec.ts > foreign-child bridge: one live conversation > keeps active child rows tracked at the limit ...
AssertionError: expected [ { …(2) }, { …(2) } ] to have a length of 1 but got 2
 ❯ test/external.spec.ts:289:25
 Tests  1 failed | 18 passed (19)
PREFIX_SPEC_EXIT=1
```

`firstStarts` 拿到 **2** 条，正是「同一子代理写出第二条 `agent-start`」这个 bug 本身。恢复 PR 源码后同一 spec 19/19 全绿。原始输出见 `spec-on-main-prefix.log`。

结论：该回归用例真能挡住这个缺陷，**CONFIRMED**。

---

## 五、阻断项与建议

### B1（阻断，须改）缺 `CHANGELOG.md` `[Unreleased]` 双语条目

- 规则出处：`docs/RELEASING.md:31` —「Every user-visible fix or feature should first be listed under `[Unreleased]` in `CHANGELOG.md`」；中文同段「每个用户可见的功能或修复，都应先写入 `CHANGELOG.md` 的 `[Unreleased]`」。`AGENTS.md` §7 同款要求。
- 现状：`git diff --name-only origin/main..pr52` 只有 5 个文件，无 `CHANGELOG.md`；`[Unreleased]` 现有条目只有 `progress.flow.visit` 一条，未覆盖本修复。
- 同类先例（全部照办）：`2c2e145`、`f9ab6ef`、`4588692` 三个修复提交都带 `CHANGELOG.md` 增量（见 `git-facts.log` 与 `git show --name-only`）。
- 影响：进度页「过一会儿冒出一条重复行、原行一直转」是用户能看见的行为改变，属于该记的「user-visible fix」。
- 要做什么：在 `[Unreleased]` 补中英双语一条，说清「并发子代理超过 32 个时，在飞的行不再被挤掉，因此不会再出现重复行/卡住行」。

### B2（不阻断，建议）PR 正文缺 §8 协作块

`AGENTS.md` §8 要求状态评论带 `FROM/TO/TASK/BASE_COMMIT/WORK_COMMIT/CHANGES/TESTS_RUN/TEST_RESULTS/LOCAL_RUNTIME_VERIFIED/BLOCKERS/NEXT_ACTION` 块。本 PR 正文是 `What changed / Why / Validation`，且明写「No local clone or local test command was run」。门禁现由本次审查补齐（§三），但评论块建议按规范补上。

### N1（可忽略）测试 import 顺序

`test/external.spec.ts:21` 把 `EXTERNAL_CHILD_LIMIT` 放在 `externalRunId` 与 `externalStopReason` 之间。本仓库 `oxlint` 未开 import 排序规则（`lint.log` 零 error），纯属可读性，不影响判定。

### N2（可忽略，机理说明）容量满且全在飞时的降级行为

32 个槽位全在飞时，新来的子代理**第一笔事件被丢掉**，等有人终局后的下一笔事件才被纳入。这是 PR 正文写明的取舍（「defer tracking the incoming child」），代价是该行少一个起点、晚一点出现，但**不会**写出重复行——比旧行为（挤掉在飞的行→重复行+卡住）明显更好。

### N3（可忽略，边界情况）`settle` 的追加失败会让槽位不可回收

`settle()`（`:563-572`）里若 `append(PROGRESS_AGENT_END)` 抛错返回 false，则 `settled` 保持 false、`closed` 也 false，该行就既不算终局也不算关闭，`childCanBeRetired` 判否 → 这个槽位在宿主存储故障期间收不回来，极端情况下新子代理会被持续拒绝。只在宿主 append 持续失败时成立，属降级路径，不构成合入阻断；记下来供后续需要时再收紧。

### N4（可忽略，潜在耦合）`reserveChildSlot` 对「已跟踪」直接放行

`reserveChildSlot`（`:404`）对已跟踪 id 返回 true，而 `openChild` 随后 `children.set` 是覆盖写。当前唯一调用点（`:596-605`）先判 `children.get(...) === undefined` 才进来，所以不会真的覆盖；但两个函数各自成立的前提是耦合的，将来若新增调用点需要留意。

---

## 六、CI 结论与来源

- 结论：**PASS**（两个 job 全绿）
- 来源命令：`gh pr checks 52 --repo free6589/dsh-grok-workflow`（`GH_CHECKS_EXIT=0`）

| Check | 结论 | 耗时 | URL |
|---|---|---|---|
| Node 22 | **pass** | 1m35s | https://github.com/free6589/dsh-grok-workflow/actions/runs/46283844028/job/141411850075 |
| Node 24 | **pass** | 1m29s | https://github.com/free6589/dsh-grok-workflow/actions/runs/46283844028/job/141411849898 |

API 复核（`gh api repos/free6589/dsh-grok-workflow/actions/runs/46283844028`，见 `ci-run.json`）：
`{"conclusion":"success","status":"completed","event":"pull_request","head_sha":"ccabe66acc9b6cf14049d2945793d1701135c478","id":46283844028,"name":"CI","html_url":"https://github.com/free6589/dsh-grok-workflow/actions/runs/46283844028"}`

`head_sha` 与 PR 头 `ccabe66` 一致，说明跑的就是本 PR 最新提交，不是过期结论。原始输出见 `ci-checks.log`。

---

## 七、冲突检查

| 检查 | 命令 | 结果 |
|---|---|---|
| 合并基 | `git merge-base origin/main pr52` | `55ea5e1f…` = 当前 `origin/main` |
| `main` 是否为 PR 祖先 | `git merge-base --is-ancestor origin/main pr52` | **YES**（PR 已跟上 `main`，领先 5 个提交） |
| 试合并 | `git merge-tree --write-tree origin/main pr52` | 退出码 **0**，产出树 `984f72d4c845453d63214c218fb7cdbbb24145ef` |
| GitHub 侧 | `gh pr view 52 --json mergeable,mergeStateStatus` | `"mergeable":"MERGEABLE"`、`"mergeStateStatus":"CLEAN"` |

**结论：无冲突，合并干净，无冲突文件。** 原始输出见 `git-facts.log`。

---

## 八、边界与未做事项

- **未做**：`git merge`/`push`/发版/改仓库可见性，一概没有执行；只在 `origin` 上做只读操作（`gh pr view/checks/diff`、`git fetch`）。
- **未做**：没有 `git commit`（含隔离区），证据文件以工作树未跟踪文件形式留下。
- **未碰线上**：没有重启/杀进程、没有连生产端口、没有读写 live `~/.dsh`；全部门禁在 `.tmp/pr-review-52-*/repo` 一次性目录里跑。
- **未改共享记忆**：`docs/`（含 `VALIDATION.md`）、他人 `.rsi/evidence/` 目录、主工作树源码一律未动。
- **scratch 清理**：审查结束后删除 `.tmp/pr-review-52-ZXIc7S/`，只留本目录证据。
- **未跑**：全量 `npm test`（`NOT_RUN`，由远端 CI 承担，Node 22/24 双绿）；`test:e2e` 实机 soak（`NOT_RUN`，超出「只审查判定」范围）。

---

## 九、证据索引（本目录）

| 文件 | 内容 |
|---|---|
| `verdict.md` | 本判定书 |
| `pr-52.diff` | `gh pr diff 52` 全量 diff（292 行） |
| `git-facts.log` | 远端、5 个提交、头/基线 SHA、祖先判定、`merge-tree`、改动文件统计 |
| `ci-checks.log` | `gh pr checks 52` 原始输出 |
| `ci-run.json` | Actions run `46283844028` 的 API 返回 |
| `typecheck.log` | 类型检查命令与输出（exit 0） |
| `lint.log` | lint 命令与输出（16 warnings / 0 errors，exit 0） |
| `spec-related.log` | 3 个相关 spec 的 92 例全绿 |
| `spec-external.log` | 被改 spec 单独复跑 19/19 |
| `spec-on-main-prefix.log` | 修复前源码下同一 spec 的红灯（`firstStarts` 得 2） |
| `verify-lib.log` | `lib/` 与 `src/` 构建产物 357 文件逐字节一致 |
| `npm-ci.log` | 依赖安装输出 |
