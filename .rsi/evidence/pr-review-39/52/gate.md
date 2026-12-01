# PR #52 隔离区门禁（本轮实测，2026-11-30T00:55–00:58）

## 0. 隔离环境

| 项 | 值 |
| --- | --- |
| PR worktree | `/tmp/pr52-rev-B2Af`，`git worktree add --detach /tmp/pr52-rev-B2Af ccabe66acc9b6cf14049d2945793d1701135c478` |
| worktree HEAD | `ccabe66acc9b6cf14049d2945793d1701135c478`（`git -C … rev-parse HEAD`） |
| 依赖 | `ln -s /home/fish/projects_mine/dsh-grok-workflow/node_modules /tmp/pr52-rev-B2Af/node_modules` |
| 是否需要 `npm ci` | **不需要**：`git diff --stat 55ea5e1 ccabe66a -- package.json package-lock.json tsconfig.json` 输出为空，依赖清单与锁文件零差异 |
| 起始工作区 | `git status --short` 空（干净） |
| 主树是否参与 | 否。四条门禁全部在 `/tmp/pr52-rev-B2Af` 内执行，主树未跑 build/lint/tsc |

原始输出均在 `logs/`，每个文件首行带本次 banner（时刻、cwd、head），可据此区分上一轮 00:45 的旧日志（已移入 `logs/prev-round-0045/`）。

## 1. 门禁 1 · typecheck

- 命令：`npx tsc -p tsconfig.json --noEmit`
- 执行：2026-11-30T00:58:41 +08:00，cwd `/tmp/pr52-rev-B2Af`
- 退出码：**0**
- 输出尾部（`logs/gate-typecheck-005841.txt` 全文）：

```
=== GATE1 typecheck 2026-11-30T00:58:41+08:00 cwd=/tmp/pr52-rev-B2Af head=ccabe66acc9b6cf14049d2945793d1701135c478
TSC_EXIT=0
```

零诊断输出 → 类型检查通过。→ CONFIRMED

## 2. 门禁 2 · lint

- 命令：`npm run lint`（= `oxlint src test --ignore-pattern 'src/client/*.js'`）
- 执行：2026-11-30T00:55:28 +08:00
- 退出码：**0**
- 输出尾部（`logs/gate-lint-005528.txt`）：

```
Found 16 warnings and 0 errors.
Finished in 77ms on 228 files with 96 rules using 6 threads.
LINT_EXIT=0
```

基线对照（同一命令在 `55ea5e1` 的 worktree `/tmp/pr52-base-4kBT` 上，`logs/baseline-lint-005632.txt`）：

```
Found 16 warnings and 0 errors.
BASE_LINT_EXIT=0
```

→ PR 与基线同为 `16 warnings / 0 errors`，**本 PR 新增 warning 为 0**。→ CONFIRMED

## 3. 门禁 3 · 相关 spec

- 命令：`npx vitest run test/external.spec.ts`（该 diff 唯一相关 spec）
- 执行：2026-11-30T00:55:45 +08:00
- 退出码：**0**
- 输出尾部（`logs/gate-spec-005545.txt`）：

```
 Test Files  1 passed (1)
      Tests  19 passed (19)
   Duration  545ms (transform 192ms, setup 0ms, import 402ms, tests 22ms, environment 0ms)
SPEC_EXIT=0
```

→ CONFIRMED（19 条全过，含本 PR 新增的容量用例）

## 4. 门禁 4 · 产物一致性

- 命令：`npm run verify:lib`
- 执行：2026-11-30T00:55:57 +08:00
- 退出码：**0**
- 输出（`logs/gate-verify-lib-005557.txt`）：

```
> dsh-grok-workflow@0.13.68 verify:lib
> node scripts/verify-lib.mjs

client bundle assembled: 479845 bytes → src/client/index.js
client bundle: 488449 bytes → lib/client.js
lib/ at ccabe66 is the build of src/ at ccabe66 (357 files, byte-identical)
VERIFYLIB_EXIT=0
```

→ PR 提交的 `lib/` 与同批 `src/` 逐字节一致（357 文件），无陈旧产物。→ CONFIRMED

门禁跑完后 worktree `git status --short` 仍为空（`verify:lib` 重组的 client bundle 与已提交内容一致，未产生脏文件）。→ CONFIRMED

## 5. 负控 · PR 的 spec 覆盖到基线源码

- 基线 worktree：`/tmp/pr52-base-4kBT`，`git worktree add --detach … 55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e`，HEAD 实测 `55ea5e1…`
- 覆盖：`cp /tmp/pr52-rev-B2Af/test/external.spec.ts test/external.spec.ts` → `git diff --stat` 显示 `1 file changed, 30 insertions(+)`（即只多出 PR 新增的那 30 行，基线其余用例未动）
- spec 文件 sha256：`30fda6ba821908777feb6e457876ca49e2e65f99ceaf9c2c2b99742222af70a2`
- 命令：`npx vitest run test/external.spec.ts`（与门禁 3 完全相同）
- 执行：2026-11-30T00:56:22 +08:00
- 退出码：**1**
- 输出（`logs/neg-control-spec-on-base-005622.txt`）：

```
 ⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  test/external.spec.ts > foreign-child bridge: one live conversation > keeps active child rows tracked at the limit and only admits an overflow child after a slot frees
AssertionError: expected [ { …(2) }, { …(2) } ] to have a length of 1 but got 2
 Test Files  1 failed (1)
      Tests  1 failed | 18 passed (19)
NEGCTL_SPEC_EXIT=1
```

解读：基线源码下同一用例失败——同一子代理 `child-active-first` 出现 **2 条** `PROGRESS_AGENT_START`（触顶时该在飞行被 `rememberBounded` 删掉，等它的 `turn/end` 到来又被重新开了一行）。PR head 上同一文件 19 条全过。⇒ 缺陷可复现、修复有效、用例非空转。→ CONFIRMED

负控跑完后已 `git checkout -- test/external.spec.ts` 复原（`git status --short` 为空），再跑基线 lint 做 §2 的对照。

## 6. 未执行项

| 项 | 状态 | 原因 |
| --- | --- | --- |
| `npm run ci`（全量） | NOT_RUN | 共享规程：全量门禁只在发版提交上跑；本轮只跑与本 diff 相关的四项 |
| `npm run build` | NOT_RUN | `verify:lib` 已覆盖「产物 = 源码构建结果」，无需再单独构建 |
| 主树任何 build/lint/tsc | NOT_RUN（按约束禁止） | 只读边界 |
| 其他 spec | NOT_RUN | 本 PR 只触及 `src/external.ts`，对应 spec 仅 `test/external.spec.ts` |
