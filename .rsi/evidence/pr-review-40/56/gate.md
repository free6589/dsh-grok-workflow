# PR #56 gate — 隔离区红绿对照

PR: fix(taskboard): identify lock owners beyond reusable PIDs
Head: 8409330fe003e314f3eecda5db33615b0d99b2e4 (fix/taskboard-lock-pid-identity)
Base(declared): d26612e2a8573f9288df2544883f6c0a2e82b1c9 (fix/taskboard-live-lock-recovery = PR #51 分支 tip)
Isolation: git worktree at /home/fish/projects_mine/dsh-grok-workflow/.tmp/wt-review (detached), npm ci with workspace-local cache.

## 注意：基底分支
#56 的 baseRefName 是 `fix/taskboard-live-lock-recovery`（PR #51 的分支），**不是 main**。origin/main d42a9ece 中不含该分支（`git merge-base --is-ancestor` 为假）。因此 #56 的改动叠在 #51 之上；#51 上轮已判定需改且保持 open，本组不触碰。

## 绿（head 源码 + head 测试）
- typecheck: `npx tsc -p tsconfig.json --noEmit` → exit 0
- lint: `npx oxlint src test --ignore-pattern 'src/client/*.js'` → exit 0, 0 errors (16 pre-existing warnings)
- spec: `npx vitest run test/taskboard.spec.ts` → 1 file, 28 tests passed

## 红（base 源码 + head 测试，仅还原 src/taskboard/store.ts 至 d26612e2）
- 结果: 1 file failed, 2 failed | 26 passed
- 失败点 `TaskBoard.withLock src/taskboard/store.ts:530`（`taskboard is held by another writer for longer than ...`）—— 复用 PID 的陈旧锁被误判为仍被持有，写入者等待到锁超时。正是本 PR 要修的“PID 复用”场景。

## 结论
回归测试真实有效（无修复则红，有修复则绿）。门禁 PASS（PR 自身代码质量合格）。但**不可合并入 main**：其基底是未合并的 #51 分支，需先并 #51 或先将 #56 rebase 到 main。
