# PR #75 gate — 隔离区红绿对照

PR: fix(a11y): expose current progress node as current step
Head: 60e1c7a2bbc0ac8f8a380cf4c6dbed9c1fa491e3 (fix/a11y-current-progress-step-2026-12-01)
Base(审查基线): 4f40c49e (origin/main 任务基线); 实际合并时 origin/main 已推进到 006dec86
Isolation: git worktree at /home/fish/projects_mine/dsh-grok-workflow/.tmp/iso-pr-d (detached, 每次 checkout PR head)，node_modules 由主仓 symlink 提供。

## 绿（head 源码 + head 测试，工作树 = origin/pr-75）
- typecheck: `npx tsc -p tsconfig.json --noEmit` → exit 0
- lint: `npx oxlint src test --ignore-pattern 'src/client/*.js'` → exit 0，0 errors（18 个既有 warning）
- spec: `npx vitest run test/progress-screen-walk.spec.ts` → 1 文件，6 tests passed

## 红（还原源码到 base + head 测试）
- `git checkout origin/main -- src/client/index.js src/client/progress-tab.js lib/client.js`（origin/main 当时=4f40c49e）后跑 `npx vitest run test/progress-screen-walk.spec.ts`
- 结果: 1 failed | 5 passed；失败点 `marks the one active progress node as the current step` —— `AssertionError: expected undefined to be 'step'`（无修复则 `aria-current` 缺失）。
- 复验: 用该 PR 真实 base 23c2a8bc 还原后重跑 → 同样 1 failed | 5 passed（仅目标测试红），红绿干净。

## 结论
回归测试真实有效（无修复则红，有修复则绿）。门禁 PASS。
