# PR #57 gate — 隔离区红绿对照

PR: fix(taskboard): reject dependency cycles
Head: d9c9c6e445bdb964bdb76174e2ddff4b094d38f4 (fix/taskboard-reject-dependency-cycles)
Base(declared): d26612e2a8573f9288df2544883f6c0a2e82b1c9 (fix/taskboard-live-lock-recovery = PR #51 分支 tip)
Isolation: git worktree at /home/fish/projects_mine/dsh-grok-workflow/.tmp/wt-review (detached), npm ci with workspace-local cache.

## 注意：draft + 基底分支
#57 是 DRAFT；CI 无任何检查（`gh pr checks 57` 报 no checks reported）。baseRefName 是 `fix/taskboard-live-lock-recovery`（PR #51 的分支），不是 main；origin/main 不含该分支。改动叠在 #51 之上。

## 绿（head 源码 + head 测试）
- typecheck: `npx tsc -p tsconfig.json --noEmit` → exit 0
- lint: `npx oxlint src test --ignore-pattern 'src/client/*.js'` → exit 0, 0 errors (16 pre-existing warnings)
- spec: `npx vitest run test/taskboard.spec.ts` → 1 file, 29 tests passed

## 红（base 源码 + head 测试，仅还原 src/taskboard/store.ts 至 d26612e2）
- 结果: 1 file failed, 2 failed | 27 passed
- 失败点 `test/taskboard.spec.ts:233`（`setDependencies` 拒绝环）与 create 前向引用环断言 —— 无修复时环被接受而非拒绝（`isTaskboardError(error, 'invalid-input')` 为假）。正是本 PR 要修的依赖环场景。

## 结论
回归测试真实有效（无修复则红，有修复则绿）。门禁 PASS（PR 自身代码质量合格）。但**不可合并入 main**：DRAFT 且基底是未合并的 #51 分支。若要让其入 main，需先 ready + 先并 #51 或 rebase 到 main。
