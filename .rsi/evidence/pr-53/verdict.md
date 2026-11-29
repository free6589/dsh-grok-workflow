# PR #53 审查判定书

- PR：<https://github.com/free6589/dsh-grok-workflow/pull/53>
- 标题：`fix(block-intake): bound retained previews across sessions`
- 分支：`fix/bound-global-block-previews` → `main`
- 审查对象：`pr53-head` = `bd852a6465bca84130f8bf56233ff4c686547bad`
- 基线：`gh-main` = `55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e`（本次抓取时的 main 头）
- 审查时刻：2026-11-30T00:47+08:00
- 范围：只读审查与判定。未合流、未发版、未 `git push`、未改任何线上实例或 live `~/.dsh`。

---

## 一、结论：需改

代码本身没查出缺陷，门禁与 CI 全绿，与 main 无冲突；唯一卡住的是两处记忆/变更记录没跟上这次行为变化（见 §七）。改完这两处即可合，**不需要改任何代码**。

若操作者判断文档可以另起一次提交补，那么这份代码按现在的样子是可合的；判定书仍然只给「需改」这一个结论，理由就是下面这两条可核对的具体缺口。

---

## 二、改动清单（逐文件，可回指 diff）

原始 diff：`pr53.diff`。共 10 文件 / +59 −4，其中 3 个是源码与本应配套的产物，7 个是 `lib/` 构建产物。

| 文件 | 变化 | 关键逻辑 |
| --- | --- | --- |
| `src/block/types.ts` | +2 | `BLOCK_INTAKE_LIMITS` 新增 `previewsTotal: 256`，注明「跨全部会话保留的预览数；过期条目也留着，直到容量淘汰」。位于 `previewTtlMs` 与 `previewsPerSession` 之间。 |
| `src/block/preview.ts` | +19 | 新增 `evictOldestGlobally()`（`:440-458` 附近）：`excess = previews.size - previewsTotal`，`excess <= 0` 直接返回；否则用 `previews.keys()` 逐条删 `excess` 个。在 `previewBlocks()` 末尾 `previews.set(...)` → `evictOldest(sessionId)` 之后增加一次调用。 |
| `test/block-preview.spec.ts` | +10 | 新增用例「跨会话预览总数超过 256 时，淘汰全局最旧项」：造 257 个**各自不同 session** 的预览，断言第 1 个 `toBeUndefined()`、第 2 个与最后 1 个 `toBeDefined()`。 |
| `lib/block/types.js` / `.d.ts` / 两个 `.map` | 产物 | 与 `types.ts` 一一对应（`previewsTotal: 256` 及注释）。 |
| `lib/block/preview.js` / `.d.ts.map` / `.js.map` | 产物 | 与 `preview.ts` 一一对应（`evictOldestGlobally` 及调用点）。 |

另：`.github/` 在最终树中**零改动**（`git diff --name-only gh-main..pr53-head -- .github/` 为空）。PR 内 4 个提交里出现过一份临时工作流 `temporary-build-handoff.yml`（`8c1930e` 加入、`bd852a6` 删除），用途是在 CI 里 `npm run build` 后把 `lib/` 提交回分支。净效果为零，无残留；但这也是本次产物由机器生成、而非本地产出的原因，所以 §四 专门独立验了一遍产物一致性。

提交序列（`diff-summary.txt`）：

```
bd852a6 chore(ci): remove temporary generated-build workflow
cfc6780 build: regenerate block preview artifacts
8c1930e ci: generate matching block preview build artifacts
aca8af6 fix(block-intake): cap retained previews across sessions
```

---

## 三、代码审视

判为**无缺陷**，理由如下（每条都能在源码或探针输出里对上）：

1. **淘汰顺序确实是「最旧优先」。** `previews` 是 `Map`，`preview.ts:157` 的注释本就写明「插入顺序即最旧在前」；每个 `previewId` 是 `bp-${randomUUID()}`，永远是新键，`set` 一律追加，不会因为覆盖既有键而打乱顺序。`keys()` 迭代出的第一个就是最旧的。
2. **边迭代边删是安全的。** 删的是迭代器当前返回的键，JS `Map` 迭代器对此有明确定义，不会漏项也不会抛错。循环上限是 `excess`，且用 `next.done` 兜底，不会越界。
3. **开销受控。** 正常情况下每次插入后 `excess` 为 0 或 1，`evictOldestGlobally` 近似 O(1)；原有的 `evictOldest(sessionId)` 是全表 `filter`，但全表总长现在被 256 封住，比改之前更便宜。
4. **既有契约没被破坏。** 过期条目照旧留在表里，`startBlock` 仍能报 `preview-expired`（`preview.ts:559-564` 的两条分支未动）。只有在容量淘汰把它挤掉之后才会退化成 `not-found`——这一点代码注释和 PR 正文都写明了，属于有意取舍（探针 D 实测到该行为）。
5. **测试设计正确。** 新用例每个 session 只放 1 个预览，因此 `previewsPerSession` 的会话内淘汰绝不会触发，测到的只能是全局淘汰；`beforeEach` 里有 `resetPreviews()`（`test/block-preview.spec.ts:53-55`），257 条预览不会漏进后续用例污染状态。

行为变化（实测，非推断）：**每会话 20 个的上限不再是绝对保底**。会话 A 自己攒满 20 个之后，别的会话再灌 237 个，A 的最旧一条会被挤掉（20 → 19）。这是 256 总额的必然结果，PR 正文也承认「以全局上限换内存有界」，但仓库里记这条不变量的地方还没改（§七第一条）。

---

## 四、门禁（隔离区实跑）

环境：scratch 克隆 `git clone` 自本机仓库后，从 GitHub 只读取 `refs/pull/53/head` 并检出；`npm ci` 退出 0（`gate/npm-ci.log`）。本机 **Node v26.8.1 / npm 11.19.0**（CI 用的是 22/24，见 §五）。

| 项 | 确切命令 | 结果 | 原始日志 |
| --- | --- | --- | --- |
| 依赖安装 | `npm ci --prefer-offline` | **PASS**（exit 0） | `gate/npm-ci.log` |
| 类型检查 | `npm run typecheck` | **PASS**（exit 0，无任何诊断输出） | `gate/typecheck-lint.log`（`TYPECHECK_EXIT=0`） |
| 静态检查 | `npm run lint` | **PASS**（exit 0，`Found 16 warnings and 0 errors.`、`Finished in 1.4s on 228 files`） | `gate/typecheck-lint.log`（`LINT_EXIT=0`） |
| 构建 | `npm run build` | **PASS**（exit 0） | `gate/build-libparity.log` |
| 产物一致 | `git diff --exit-code -- lib/` | **PASS**（exit 0，构建后 `lib/` 无差异） | `gate/build-libparity.log` |
| 产物自证 | `npm run verify:lib` | **PASS**：`lib/ at bd852a6 is the build of src/ at bd852a6 (357 files, byte-identical)` | `gate/verify-lib.log` |
| 本次改动 spec | `npx vitest run test/block-preview.spec.ts` | **PASS**：`Test Files 1 passed (1)`、`Tests 96 passed (96)` | `gate/spec-block-preview.log` |
| 同区相关 spec | `npx vitest run test/block-preview.spec.ts test/block-ledger.spec.ts test/m3-intake.spec.ts test/block-tools.spec.ts` | **PASS**：`Test Files 4 passed (4)`、`Tests 166 passed (166)` | `gate/spec-related.log` |
| 边界探针 | `node probe.mjs`（对 PR head 的 `lib/` 实跑，纯内存，不落盘不碰 `~/.dsh`） | **PASS**，见下 | `gate/probe.mjs`、`gate/probe-output.log` |

探针输出（`gate/probe-output.log` 原文）：

```
previewsTotal=256 previewsPerSession=20
A at-cap(256): alive=256 first=kept
B cap+1: alive=256 oldest=gone newest=kept
C after A fills its own cap: A alive=20/20
C after 237 filler previews from other sessions: A alive=19/20
D expired entry retained under cap: present (start would say preview-expired)
D same entry after capacity eviction: absent (start would now say not-found)
```

A 证明到 256 个为止一个都不淘汰；B 证明第 257 个只挤掉最旧、总数回到 256、最新保留；C/D 是 §三 末段与 §三.4 两条取舍的实证。

**未执行项（NOT_RUN，不冒充通过）**：

- 整仓 `npm run ci`：NOT_RUN。按 `AGENTS.md` §12 块内门禁只跑「typecheck + lint + 本次改动相关 spec」，整仓门禁留给发布提交，且远端 CI 已在 22/24 跑过全量。
- 全量 `vitest run`（124 文件级）：NOT_RUN，理由同上；本区 4 份相关 spec 已跑。
- 本机 Node 22 / 24 复跑：NOT_RUN（本机只有 v26.8.1），该项由远端 CI 覆盖。
- e2e / so/真机 soak：NOT_RUN。本改动是纯内存的数据结构上限，不涉及路由、UI、磁盘格式或插件装载，无 soak 对象。

---

## 五、CI 结论与来源

来源：`gh pr checks 53 --repo free6589/dsh-grok-workflow`（原文存 `ci-checks.txt`），抓取于 2026-11-30T00:47+08:00。

```
Node 22	pass	1m26s	https://github.com/free6589/dsh-grok-workflow/actions/runs/46284311234/job/141413350808
Node 24	pass	1m18s	https://github.com/free6589/dsh-grok-workflow/actions/runs/46284311234/job/141413351055
```

**两项全部 PASS**，run id `46284311234`。该工作流（`.github/workflows/ci.yml`）的步骤是 `npm ci` → `typecheck` → `lint` → `build` → **`git diff --exit-code -- lib/`** → `npm test` → `npm pack --dry-run`，也就是说远端 CI 自己在 Node 22 和 24 上各验了一遍「提交的 `lib/` 就是 `src/` 的产物」——这正好补上本次产物由 CI 生成带来的疑点。§四 的本地 `verify:lib`（357 文件逐字节一致）与之独立互证。

PR 正文自述「No local clone or local test command was run」，与提交序列里那份临时构建工作流吻合；这一点不构成缺陷，因为产物一致性有 CI 的 `git diff --exit-code -- lib/` 与本地 `verify:lib` 两道独立检查兜底。

---

## 六、冲突检查

**干净，无冲突。**

| 检查 | 命令 / 来源 | 结果 |
| --- | --- | --- |
| GitHub 判定 | `gh pr view 53 --json mergeable,mergeStateStatus`（`pr-metadata.json`） | `"mergeable":"MERGEABLE"`、`"mergeStateStatus":"CLEAN"` |
| 本地三方合并 | `git merge-tree --write-tree --name-only gh-main pr53-head`（`conflict-check.txt`） | 退出 0，除结果树 oid `e1c1a51...` 外无任何冲突行 |
| 分叉程度 | `git merge-base gh-main pr53-head` | `55ea5e1...`，**等于当前 main 头**，PR 就长在 main 顶端，无落后提交 |
| GitHub 测试合并 | `refs/pull/53/merge` = `fd4c496` | 存在，说明 GitHub 能成功构造合并提交 |

冲突文件：**无**。

---

## 七、判定理由（需改的两条）

这两条都是「记录没跟上行为」，不是代码错。

1. **`docs/knowledge/DECISIONS.md` 的不变量清单已经过时。** 该文件在 D-135 的 Consequences 里逐项列举上限：「上限集中在一个常量 `BLOCK_INTAKE_LIMITS`（3 块 / 10 分钟预览 TTL / 20 个活预览 / 20 版 / 200 条心跳），改口径只改一处。」现在常量里多了一个 256 的全局预览上限，这句话既不完整，也违背了它自己那句「改口径只改一处」的记账承诺。`AGENTS.md` §6 要求「durable fact 变化即更新记忆」，这次属于该更新的那一类。
2. **`CHANGELOG.md` 的 `[Unreleased]` 没有条目。** 这次改动是可观察的行为变化：一条本来能答 `preview-expired` 的旧预览，在容量淘汰之后会改答 `not-found`；一个会话自己攒的 20 条也会被无关会话的流量挤掉（§四 探针 C/D）。`AGENTS.md` §7 要求用户可见的变化记进 `[Unreleased]`（中英双语）。是否算「用户可见」可以商量，但对照本仓库一贯的记忆纪律，它够格。

建议补法：两处各加一段，写清 256 的全局上限、淘汰序（跨会话最旧优先）、以及「会话内 20 条不再是绝对保底、过期条目被容量挤掉后报 `not-found`」这三件事。不需要动代码、不需要重跑门禁（仅文档）。

---

## 八、边界声明

- 未做任何合流、发版、`git push`、改仓库可见性；本次对 GitHub 只有读操作（`gh pr view` / `gh pr checks` / `gh pr diff` / `git ls-remote` / `git fetch` PR ref）。
- 未触碰线上运行实例、未重启或杀进程、未改 live `~/.dsh`、未写任何凭据。
- 只写了 `.rsi/evidence/pr-53/` 与 `.tmp/pr-review-53/`；`docs/`、`src/`、`test/`、`lib/` 在**主工作树**里一个字节都没动，全部动作发生在 scratch 克隆内。
- scratch（`.tmp/pr-review-53/`，含克隆与 `node_modules`）在证据落盘后删除；保留的只有本目录。

## 九、证据文件

| 文件 | 内容 |
| --- | --- |
| `verdict.md` | 本判定书 |
| `pr53.diff` | `gh pr diff 53` 原始 diff |
| `diff-summary.txt` | `git diff --stat` + PR 提交序列 |
| `pr-metadata.json` | PR 元数据（含 mergeable / mergeStateStatus） |
| `ci-checks.txt` | `gh pr checks 53` 原始输出 |
| `conflict-check.txt` | `merge-tree` / `merge-base` / 测试合并 ref |
| `gate/npm-ci.log` | 依赖安装 |
| `gate/typecheck-lint.log` | typecheck + lint 原文 |
| `gate/build-libparity.log` | build 与 `git diff --exit-code -- lib/` |
| `gate/verify-lib.log` | `verify:lib` 逐字节比对结论 |
| `gate/spec-block-preview.log` | 本次改动 spec |
| `gate/spec-related.log` | 同区 4 份 spec |
| `gate/probe.mjs`、`gate/probe-output.log` | 边界探针脚本与输出 |
