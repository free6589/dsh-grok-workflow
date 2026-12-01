# PR #83 判定书 —— fix(workflow): enforce per-wave execution, verification and review barriers

评审日期：2026-12-01
评审范围：`fix/workflow-wave-phase-barriers-2026-12-01` → `main`
判定：**可合**（已合入，见 merge sha）

## 1. Diff 实质

- 5 文件，786+/733-。核心：把工作流执行改为按波次（per-wave）的三段屏障——一个依赖波在尝试轮内推进时，先让**全部 worker 落定**，再让**全部 verifier 落定**，最后让**全部 supervisor 落定**；失败任务只能在当前轮全部完成后进入下一轮。
- `src/script-parts/main.ts`：`runWave` 改为 async，用 `createTaskState`/`beginTaskAttempt`/`runTaskWorker`/`runTaskVerifier`/`runTaskSupervisor` + 各自的 `*Safely` 包装，把原来单任务内嵌的 worker→verifier→supervisor 顺序改成波级屏障；worker 格式修复、verifier 重发/再提交保留在各阶段内部。
- 测试：`test/waves.spec.ts`（+2：全波 worker 完成才启动 verifier；全波 verifier 完成才启动 supervisor）、`test/dead-routes.spec.ts`（调用顺序断言更新为波级顺序）、`test/failure-paths.spec.ts`（stage 崩溃与 pool 崩溃安全网更新）。
- lib/script-parts/main.js 产物同步。

## 2. 远端 CI 与合并状态

- 旧 head `b4e8e25` CI：run 46540401498 —— Node 22 PASS (1m40s)、Node 24 PASS (1m19s)，全绿。
- 合 #82 后实测：`mergeStateStatus=CLEAN`、`mergeable=MERGEABLE`（对含 #82 的新 main）。

## 3. 从旧基挪到含 #82 的 main 上（rebase/merge 与冲突处理）

- 采用 **merge origin/main 进分支**（保证后续为普通 push，不 force-push）。
- 在隔离副本 `git merge origin/main`（origin/main = fc86a2e，含 #82）：合并**干净**，`git diff --name-only --diff-filter=U` 为空，**无冲突、无需解、无丢 hunk**。
- 合并后核验：`#82 的 merge commit fc86a2e 是 #83 分支 head b35c035 的祖先`（merge-base --is-ancestor = YES）；#82 标记（`engineMaxTotalAgents`/`Math.min(estimate`/`HARD_LIMITS` import）与 #83 标记（`runTaskWorkerSafely`/`runTaskVerifierSafely`/`runTaskSupervisorSafely`/“barrier between every stage”注释）在合并后的 `src/script-parts/main.ts` 中**同时存在**。
- 合并后 head = `b35c0355e48cc20e158160476d9f229bf6985a9b`。
- 推送：`git push origin pr83:fix/workflow-wave-phase-barriers-2026-12-01`（普通 push，`b4e8e25..b35c035` 快进，非 force-push）。

## 4. 门禁命令与结果（临时基 b35c035 上，合前）

| 命令 | 结果 | 计数 |
|---|---|---|
| `npm run typecheck` | exit 0 | — |
| `npm run lint` | exit 0 | 20 warnings / 0 errors（与基线一致，无新增 error） |
| `npx vitest run test/waves.spec.ts test/dead-routes.spec.ts test/failure-paths.spec.ts test/routing.spec.ts test/team-engine.spec.ts` | exit 0 | 5 files / 109 tests 全绿 |

## 5. 合入后新 main（49ccd795）上门禁复跑

| 命令 | 结果 | 计数 |
|---|---|---|
| `npm run typecheck` | exit 0 | — |
| `npm run lint` | exit 0 | 20 warnings / 0 errors（基线 20w/0e，无新增） |
| `npx vitest run test/waves.spec.ts test/dead-routes.spec.ts test/failure-paths.spec.ts test/routing.spec.ts test/team-engine.spec.ts` | exit 0 | 5 files / 109 tests 全绿（waves 30 / dead-routes 24 / failure-paths 15 / routing 26 / team-engine 14） |

- 新 head `b35c035` 的远端 CI：run 46545782053 —— Node 22 PASS (1m9s)、Node 24 PASS (1m20s)，全绿（合入时该 run 处于 pending/UNSTABLE，合入后确认转绿）。

## 6. 重叠/冲突处理（两 PR 同改 main.ts 的串行说明）

- #82 与 #83 同改 `src/script-parts/main.ts` 与 `lib/script-parts/main.js`，故**串行**：#82 先合（fc86a2e），#83 再以 merge origin/main 方式叠到含 #82 的 main 上（见 §3），最后合 #83。
- 两者改动区间在 main.ts 内不重叠（#82 改 import + maxTotalAgentsFor + buildWorkflowRequest 区域；#83 改 guestMain/runWaves/runTaskUnsafe 区域），合并干净无 hunk 丢失。

## 7. 判定与 merge sha

- 判定：**可合**。
- 合入方式：`gh pr merge 83 --merge`（GitHub merge commit）。
- merge sha：`49ccd795e1194d78d4806ac8a1fcad012a4f0288`
- 合入时间：2026-12-01T00:30:40Z
- merge commit 父：`fc86a2e`（#82 merge）+ `b35c035`（#83 分支 head）——即 #83 确实叠在含 #82 的 main 之上。
- 状态：state=MERGED。
