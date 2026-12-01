# PR #82 判定书 —— fix(workflow): cap child-agent budget at engine limit

评审日期：2026-12-01
评审范围：`fix/cap-workflow-agent-budget-2026-12-01` → `main`
判定：**可合**（已合入，见 merge sha）

## 1. Diff 实质

- 22 文件，174+/25-。核心修复：插件对 `maxTotalAgents` 的保守最坏情况估算（worst-case estimate）超过 PTC workflow engine 每 run 上限 1000 时，引擎会拒绝启动；此前插件把该估算直接当作引擎请求值传入。
- `src/config.ts`：新增 `HARD_LIMITS.maxTotalAgents = 1000`。
- `src/team-engine.ts`：新增 `workflowEngineMaxTotalAgents(ctx)`，从镜像引擎配置读实际上限，非法值回退 1000。
- `src/script-parts/main.ts`：`maxTotalAgentsFor()` 增加 `engineMaxTotalAgents` 参数并 `return Math.min(estimate, cap)`；`buildWorkflowRequest()` 增加 `engineMaxTotalAgents` 参数并透传。
- `src/run.ts`：把 `workflowEngineMaxTotalAgents(ctx)` 传入 `buildWorkflowRequest`。
- 测试：`test/routing.spec.ts`（估算超限→封顶 1000、更紧的 400 被尊重）、`test/team-engine.spec.ts`（读取镜像上限并回退）。
- 文档：`docs/knowledge/VALIDATION-AGENT-BUDGET-2026-12-01.md`；lib/ 产物同步。
- 不做任务并发/重试/验证降级作为绕行（符合 §14 记忆）。

## 2. 远端 CI 与合并状态（合前实测）

- CI：run 46534675439 —— Node 22 PASS (1m29s)、Node 24 PASS (1m31s)，全绿。
- `mergeable=MERGEABLE`、`mergeStateStatus=CLEAN`（对当前 main 7bce9497）。

## 3. 门禁命令与结果（合入后 main fc86a2e 上实跑）

| 命令 | 结果 | 计数 |
|---|---|---|
| `npm run typecheck` | exit 0 | — |
| `npm run lint` | exit 0 | 20 warnings / 0 errors（与改动前基线 20w/0e 一致，无新增 error） |
| `npx vitest run test/routing.spec.ts test/team-engine.spec.ts` | exit 0 | 2 files / 40 tests 全绿 |

基线（合前 main 7bce9497）：typecheck exit 0；lint 20 warnings / 0 errors。

## 4. 名额封顶真实执行验证（对已构建 lib 实跑，非只读 diff）

用 `resolveConfig` + `buildWorkflowRequest`（lib/config.js + lib/script.js）实跑：

```
engineCeiling (HARD_LIMITS.maxTotalAgents) = 1000
场景A（maxTasks=100, maxRetries=0, 1-route chains, guardian）：
  worstCaseEstimate          = 4820      （≈5000，超过引擎上限）
  engineRequest.maxTotalAgents = 1000    （封顶）
  args.maxTotalAgents          = 1000    （封顶）
  capped = true
场景B（maxTasks=100, maxRetries=3, 50-route chains, guardian）：
  worstCaseEstimate          = 240902
  engineRequest.maxTotalAgents = 1000
  args.maxTotalAgents          = 1000
  capped = true
```

即：以超过引擎上限的估算值（4820/240902，约 5000 及以上）构建引擎请求，实际落到子代理名额预算 = 1000。封顶成立。

## 5. 重叠/冲突处理

- #82 与 #83 都改 `src/script-parts/main.ts` 与 `lib/script-parts/main.js`，必须串行。
- 本 PR 先合（本判定书），#83 再叠到含本 PR 的新 main 上（见 pr83-judgment.md）。
- 本 PR 单独合入时对 main 无冲突（CLEAN）。

## 6. 判定与 merge sha

- 判定：**可合**。
- 合入方式：`gh pr merge 82 --merge`（GitHub merge commit）。
- merge sha：`fc86a2e60b8a420f39d7c29dac5a068d4b5b9af3`
- 合入时间：2026-12-01T00:25:10Z
- 状态：state=MERGED。
