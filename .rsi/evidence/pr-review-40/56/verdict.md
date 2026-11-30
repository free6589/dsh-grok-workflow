# PR #56 判定书 — 不合（暂不可合并入 main）

## 基本信息
- PR: #56 fix(taskboard): identify lock owners beyond reusable PIDs
- Head: 8409330fe003e314f3eecda5db33615b0d99b2e4 (fix/taskboard-lock-pid-identity)
- Base: `fix/taskboard-live-lock-recovery`（PR #51 分支 tip d26612e2）—— **不是 main**
- 类型: bugfix（PID 复用导致陈旧锁被误判为活锁）

## Diff 摘要（相对其声明基底 d26612e2）
10 文件，+218/−14。核心: src/taskboard/store.ts（锁所有者身份判定，进程启动令牌区分复用 PID，保留数字旧式 owner）；同步 lib/taskboard/store.* 产物。测试: test/taskboard.spec.ts（+18）。详见 diff.patch。

## CI 状态（远程）
- Node 22: pass 1m21s (run 46287418109)
- Node 24: pass 1m8s (run 46287418109)

## 隔离区门禁（红绿对照）
- typecheck: exit 0
- lint: exit 0，0 errors（16 warnings，既有文件，本 PR 触碰文件无新增）
- spec: `vitest run test/taskboard.spec.ts` → 28 passed
- 红: 仅还原 src/taskboard/store.ts 至 d26612e2 后跑 taskboard.spec → 2 failed | 26 passed，失败点 `withLock src/taskboard/store.ts:530`（复用 PID 陈旧锁被当作仍持有，写入者等锁超时）
- 结论: 回归测试真实有效，门禁 PASS（PR 自身代码质量合格）。详见 gate.md。

## 与 origin/main 冲突检查（关键）
- 相对其声明基底（#51 分支）: MERGEABLE / CLEAN。
- 但 **相对 origin/main**: `git merge-base --is-ancestor origin/fix/taskboard-live-lock-recovery origin/main` 为假 —— #51 分支不在 main 中。
- #56 的 head 在 origin/main 之外含 23 个提交，其中末 4 个（b81364e8、3bd7ce39、f12bb04b、d26612e2）属于 **#51**。
- `gh pr merge 56 --merge` 只会把 head 并入其声明基底 `fix/taskboard-live-lock-recovery`（即 #51 分支），**不会进 main**，且会改动必须保持 open 的 #51 分支。

## 判定
**不合（保持原状态，不合并）**。理由: 本 PR 叠在未合并的 #51 分支之上，而 #51 上轮已判定需改、本组不触碰。要使其入 main，须先合 #51，或将 #56 rebase 到 main（后者需 force-push/新提交，均超出本批约束）。在 #51 并入或 rebase 完成前，`gh pr merge 56` 无法达成“合并入 main”，故不执行。保持 #56 OPEN 不变。
