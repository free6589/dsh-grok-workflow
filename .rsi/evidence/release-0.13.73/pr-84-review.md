# PR #84 复核判定书

CONFIRMED —— 下面每条命令都在本机 checkout `/home/fish/projects_mine/dsh-grok-workflow` 里真跑过，
输出原文摘录在 §5、§7。

## 0. 结论（先说人话）

已合入。PR #84 只有一处真正的逻辑改动：规划任务被拒时，报错从「不是合法任务」改成点名是哪个字段、
为什么不行。其余是新加的测试、清掉 lint 警告、以及随之重建的产物文件。

语义没变：该接受的计划还是接受，该拒的还是拒，只是拒的时候把原因说清楚了。这一点不是靠 PR 作者
的自述，是靠未改动的旧 spec 仍然全绿、以及 replan 那条腿的行为未受影响来确认的。

一个遗留，需要发版任务处理：`CHANGELOG.md` 的 `[Unreleased]` 段里没有 #84 这一条。这条改动
用户看得见（报错文案变了），发版写 `[0.13.73]` 段时应该补上中英各一条。

## 1. 基线（以实际 fetch 为准，未使用任何写死的 SHA 做判断）

```
$ timeout 120 git fetch origin --prune
（无冲突，exit 0）

$ git log --oneline -3 origin/main          # fetch 后、合并前
8d0cc58e docs(memory): v0.13.72 release closeout
67ec1590 release: v0.13.72 名额封顶引擎上限+每波屏障+带图行保图
3ee21947 Merge pull request #49 from free6589/fix/preserve-progress-images-on-update
```

- 合并前 origin/main = `8d0cc58e`，与 PR 的 baseRefOid 一致，说明 PR 是基于当前 main 头的。
- PR 分支 `fix/plan-diag-2026-12-01` 只有 1 个提交：`6c36cadd fix(plan): name the field when a planned task is rejected`。
- 合并后 origin/main = `e807291b`。

## 2. PR 元数据

| 项 | 合并前 | 合并后 |
| --- | --- | --- |
| `state` | OPEN | **MERGED** |
| `mergedAt` | null | 2026-12-01T08:16:57Z |
| `mergeCommit` | null | `e807291bcdfe4b44ffa14ba7b767074e63bf994a` |
| `mergeable` | **MERGEABLE** | UNKNOWN（已合并，GitHub 不再计算） |
| `mergeStateStatus` | **CLEAN** | — |
| `baseRefName` | main | main |
| `changedFiles` / `+` / `-` | 32 / 686 / 116 | — |

远端 CI（合并前，PR head 6c36cadd）：

```
$ timeout 120 gh pr checks 84
Node 22	pass	1m38s	https://github.com/free6589/dsh-grok-workflow/actions/runs/46587197758/job/142435847599
Node 24	pass	1m28s	https://github.com/free6589/dsh-grok-workflow/actions/runs/46587197758/job/142435847877
```

## 3. 改动范围（逐文件点名）

### 3.1 诊断文案（唯一的逻辑改动）

- `src/script-parts/plan-norm.ts`（+127/−，净增约 100 行）

这个文件是 guest 源码：`export function guestPlanNorm(): string{  return String.raw\`...\` }`，
由 `src/script-parts/main.ts:1084` 拼进 `WORKFLOW_SCRIPT`。所以这个文件的 diff 就是实际被执行的代码，
不存在「源码改了但产物没跟上」的中间层。

改了什么：

- 新增模块级 `taskRejection`、`rejectTask(cause)`、`taskText(value, max, field, required)`、
  `taskRejectionText()`，以及 `noteCause(field, cause)`。
- `normalizeTask` 的每一处 `return null` 都换成带字段名的 `rejectTask(...)`。
- `boundedTextList`、`normalizeDependsOn` 多了一个可选的 `field` 参数。
- 两个报错拼装点：`'wave ' + (w+1) + ' task ' + (i+1) + ': ' + taskRejectionText()` 与
  `'task ' + (i+1) + ': ' + taskRejectionText()`。
- `normalizePlan` 开头与 `normalizeTask` 开头各清一次 `taskRejection`，防止复提交继承上一次的原因。

### 3.2 新增 spec

- `test/plan-diag.spec.ts`（新增，+314 行，36 个用例）

驱动真实的 `WORKFLOW_SCRIPT`（走 `test/helpers.ts` 的 `runWorkflowScript`），每个可区分的拒绝原因
一个用例；每个拒绝用例都同时断言 `report.plan.source === 'fallback'`、`report.errors` 里的 Plan 条目
与 `report.plan.error` 逐字相等、`assertWorkflowReport` 不抛——即「消息变了，接受的集合没变」被
用例本身钉住了。实测 36 passed（§5）。

### 3.3 lint 清理（语义不变，逐处核对过）

源码 4 个：

- `src/index.ts` —— 删未使用的 `MAX_TIMER_DELAY_MS` 与 `WorkflowReport` 导入。
- `src/records.ts` —— `[...set]` → `Array.from(set)`，仍是快照。
- `src/redact.ts` —— 字符类里 `\[` → `[`，正则语义完全相同（等价转义）。
- `src/team-engine.ts` —— 删未使用的私有函数 `activationParent`。核对过 `src/`、`test/` 里
  已无任何引用（`grep -rn "activationParent" src/ test/` 均为 NONE），其行为在 `withActivationParent` 里。

测试 11 个：`test/delivery.spec.ts`、`test/iterate.spec.ts`、`test/null-collapse.spec.ts`、
`test/panel-links.spec.ts`、`test/replan.spec.ts`、`test/soak-gaps-logic.spec.ts`、
`test/step-count-unify.spec.ts`、`test/timeout-config.spec.ts`、`test/timeout.spec.ts`、
`test/unload-drain.spec.ts`、`test/waves.spec.ts` —— 全是删未使用导入/变量、给未使用解构改名加下划线、
`[...]` 换 `Array.from`、`let` 改 `const` 这类清理。

其中两处值得单独说明，因为看起来像改语义，实际不是：

- `test/delivery.spec.ts`：`{( status, attempts, error, ...rest })` → `{( status: _status, attempts: _attempts, error: _error, ...rest })`。
  解构取剩余属性时，键是靠「出现在模式里」被排除的，改名不影响 `rest` 的内容。仍是「三个键离开 rest」。
- `test/timeout.spec.ts` / `test/waves.spec.ts`：未使用的绑定改名 `_runArgs` / 去掉 `const run =`。
  若这两个值真被后面用到，改名就会编译不过——typecheck exit 0 即是反证。

### 3.4 三处之外的附带项（明确列出）

任务描述把范围概括为「诊断文案 + 新 spec + lint 清理」三处。严格按 `git diff --name-status` 数，
还有两类文件不在那三处里，逐一说明：

1. **`lib/` 下 14 个文件**（`lib/index.js`、`lib/records.js`、`lib/redact.js`、`lib/script-parts/plan-norm.js`、
   `lib/team-engine.js` 及各自的 `.map` / `.d.ts.map`）。这是构建产物。仓库规约（AGENTS §7）要求
   提交的 `lib/` 必须是 `src/` 的构建，所以改源码必然连带改产物。
   已用 `npm run verify:lib` 独立验证产物不是手改的：

   ```
   lib/ at 6c36cadd is the build of src/ at 6c36cadd (357 files, byte-identical)   # PR 分支上
   lib/ at e807291b is the build of src/ at e807291b (357 files, byte-identical)   # 合并后的 main 上
   ```

   另外核对产物内容与源码一致：`grep -c "is not a valid task" lib/script-parts/plan-norm.js` → `0`
   （旧文案已不存在），`grep -n "acceptanceCriteria is empty" lib/script-parts/plan-norm.js` → 第 397 行，
   `grep -n "id has invalid characters" ...` → 第 412 行。

2. **`.rsi/evidence/plan-diag/fixes.md`（新增，+129 行）**。这是 PR 自带的证据文档，不是代码。
   按 AGENTS §3「持久证据放 `.rsi/evidence/`」是合规位置。内容我读过，与我自己跑出来的结果一致
   （36 例、20 个 lint 警告清完、lib 逐字节一致）。

结论：**没有范围外的代码改动**。除上述两类，改动只落在 `src/script-parts/plan-norm.ts`、
`test/plan-diag.spec.ts` 和 lint 清理。

## 4. 「语义不变」的判定依据

不是采信 PR 自述，是四条互相独立的检查：

1. **源码即执行码**：`plan-norm.ts` 是 `String.raw` 片段，读到的 diff 就是跑起来的那段代码。
2. **逐条谓词对照**：把旧的 `boundedText`/`boundedTextList`/`normalizeDependsOn` 与新的
   `taskText`/`boundedTextList(+field)`/`normalizeDependsOn(+field)` 逐个分支对照——
   非字符串、超长、必填为空、数组非列表、元素超界、空元素、重复项、id 正则，判定条件一一对应，
   只是把 `return null` 换成了「记下原因再 return null」。旧代码是先算完再一次性判断，新代码是
   算一个判一个；因为任何一处失败都导致整体拒绝，顺序变化不改变接受/拒绝的结果。
3. **replan 那条腿没被牵连**：`src/script-parts/replan.ts` 未被改动，它调用
   `boundedTextList(...)`（3 个参数）与 `normalizeDependsOn(...)`（1 个参数）——即 `field === undefined`，
   此时 `noteCause` 是空操作（`if (field !== undefined)`），旧的不带原因的静默 null 行为原样保留。
   `main.ts:1084` 的拼接顺序确认 `guestPlanNorm()` 在 `guestReplan()` 之前，两者共享同一作用域，
   所以「可选参数」是必需的设计，不是摆设。
4. **未改动的旧 spec 仍然全绿**：`test/fallback-shards.spec.ts`、`test/objective-limit.spec.ts`、
   `test/wave4-acceptance.spec.ts`、`test/report.spec.ts` 这四个 PR 一行没碰的文件，覆盖的正是
   计划被拒后的降级路径，在改后的代码上 81 个用例全过（§5）。如果接受集合变了，这几个会先炸。

## 5. 门禁（命令原文与结果）

### 5.1 合并前，在 PR 分支 `6c36cadd` 上

| 命令 | 结果 |
| --- | --- |
| `timeout 120 npm run typecheck` | exit 0 |
| `timeout 120 npm run lint` | `Found 0 warnings and 0 errors.`（232 files，96 rules）exit 0 |
| `timeout 120 npx vitest run test/plan-diag.spec.ts test/planner-resubmit.spec.ts test/waves.spec.ts test/replan.spec.ts` | 4 files，**103 tests passed**，exit 0（其中 plan-diag 36） |
| `timeout 120 npx vitest run test/fallback-shards.spec.ts test/objective-limit.spec.ts test/wave4-acceptance.spec.ts test/report.spec.ts` | 4 files，**81 tests passed**，exit 0 |
| `timeout 120 npm run verify:lib` | `lib/ at 6c36cadd is the build of src/ at 6c36cadd (357 files, byte-identical)`，exit 0 |

### 5.2 合并后，在 main `e807291b` 上复跑

| 命令 | 结果 |
| --- | --- |
| `timeout 120 npm run typecheck` | exit 0 |
| `timeout 120 npm run lint` | `Found 0 warnings and 0 errors.` exit 0 |
| `timeout 120 npm run verify:lib` | `lib/ at e807291b is the build of src/ at e807291b (357 files, byte-identical)`，exit 0 |
| `timeout 120 npx vitest run test/plan-diag.spec.ts test/planner-resubmit.spec.ts test/waves.spec.ts test/replan.spec.ts test/fallback-shards.spec.ts test/objective-limit.spec.ts test/wave4-acceptance.spec.ts test/report.spec.ts` | 8 files，**184 tests passed**，exit 0 |

`verify:lib` 不在任务点名的三条门禁里，但这次 PR 改了 `lib/`，产物是否与源码一致直接关系到
「改动范围是否只有源码」这个判断，所以一并跑了。

### 5.3 收尾复核，在当时的 origin/main `32467503` 上再跑一遍

证据文档与合并提交都在 main 上之后，又独立跑了一轮，确认门禁结论不是靠某一次运行：

| 命令 | 结果 |
| --- | --- |
| `timeout 120 npm run typecheck` | exit 0 |
| `timeout 120 npm run lint` | `Found 0 warnings and 0 errors.`（232 files，96 rules）exit 0 |
| `timeout 120 npx vitest run test/plan-diag.spec.ts test/planner-resubmit.spec.ts test/waves.spec.ts test/replan.spec.ts` | 4 files，**103 tests passed**，exit 0（plan-diag 36） |
| `timeout 120 npx vitest run test/fallback-shards.spec.ts test/objective-limit.spec.ts test/wave4-acceptance.spec.ts test/report.spec.ts` | 4 files，**81 tests passed**，exit 0 |
| `timeout 120 npm run verify:lib` | `lib/ at 32467503 is the build of src/ at 32467503 (357 files, byte-identical)`，exit 0 |

产物内容与源码一致也复核过：`grep -c "is not a valid task" lib/script-parts/plan-norm.js` → `0`；
`acceptanceCriteria is empty` → 第 397 行；`id has invalid characters` → 第 412 行。

### 5.4 文件数对账

32 个改动文件 = `lib/` 14 + `src/` 5（4 个 lint 清理 + `plan-norm.ts`）+ `test/` 12（11 个 lint 清理
+ 新增 `plan-diag.spec.ts`）+ `.rsi/evidence/plan-diag/fixes.md` 1。逐类数与
`git diff --name-only 8d0cc58e 6c36cadd -- <path>` 的实际输出一致。

## 6. 冲突

无。合并前 `mergeable: MERGEABLE`、`mergeStateStatus: CLEAN`，全程没有出现冲突，也没有做过任何
冲突解决。因此不存在「解决后重跑门禁」这一项。

## 7. 合并动作与验证

```
$ timeout 120 gh pr merge 84 --merge
（exit 0，无输出）

$ gh pr view 84 --json state,mergedAt,mergeCommit
{"state":"MERGED","mergedAt":"2026-12-01T08:16:57Z","mergeCommit":{"oid":"e807291b..."}}

$ git merge-base --is-ancestor e807291b origin/main && echo yes
yes

$ git rev-list --parents -n 1 e807291b
e807291b 8d0cc58e 6c36cadd          # 两个父提交 → 是真 merge commit，不是 squash/rebase

$ git diff --stat 6c36cadd e807291b
（空输出）                            # 合并后的树与 PR head 的树完全相同，没有夹带
```

全程未使用 force-push，未改写任何共享历史，未移动或删除任何 tag。

## 8. 遗留与下一步

1. **`CHANGELOG.md` 缺 #84 条目**（用户可见：报错文案从「不是合法任务」变成「wave 2 task 1: title 为空」）。
   当前 `[Unreleased]` 只有一条降级兼容说明。发版写 `[0.13.73]` 段时应补中英各一条。
2. `package.json` / `package-lock.json` 仍是 `0.13.72`，未 bump——属于发版任务的步骤，不是本 PR 的缺失。
3. ~~`fix/plan-diag-2026-12-01` 分支已合并，按 AGENTS §5 应在 24 小时内删除。~~
   已在本次收尾里删掉（本地 `git branch -d`，远端 `git push origin --delete`，两处 exit 0）。

## 9. 明确未做（NOT_RUN）

- 全量 `npm run ci`：按 AGENTS §12，功能块内只跑 typecheck + lint + 相关 spec，全量留到发版提交那一次。
- soak / 真实运行态验证：本改动只影响拒绝时的报错字符串，不触达路由、入场、并发或产物路径，
  按 AGENTS §12「只跑改动触达的状态」跳过。
- 未执行 `dsh plugin add`，未碰 live profile，未触碰 core/kernel，未重启任何实例。
