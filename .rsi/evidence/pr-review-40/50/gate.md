# PR #50 gate — 隔离区红绿对照

PR: fix(tool): render background admission receipts safely
Head: 1d4a50172131895c0c956acde6067c95f473bc83 (fix/render-background-run-admission)
Base: d42a9ece994939cb8e0d616c25a8fc8dd3420be7 (origin/main)
Isolation: git worktree at /home/fish/projects_mine/dsh-grok-workflow/.tmp/wt-review (detached), npm ci with workspace-local cache.

## 绿（head 源码 + head 测试）
- typecheck: `npx tsc -p tsconfig.json --noEmit` → exit 0
- lint: `npx oxlint src test --ignore-pattern 'src/client/*.js'` → exit 0, 0 errors (17 pre-existing warnings)
- spec: `npx vitest run test/report-audit.spec.ts test/plugin-lifecycle.spec.ts` → 2 files, 32 tests passed

## 红（base 源码 + head 测试，仅还原 src/index.ts）
- `git checkout <base> -- src/index.ts` 后跑 `npx vitest run test/plugin-lifecycle.spec.ts`
- 结果: 1 failed | 18 passed；失败点 `render src/index.ts:300:17` —— 正是本 PR 修复的渲染器，对后台受理回执（BackgroundRunView）访问 report-only 字段失败。

## 结论
回归测试真实有效（无修复则红，有修复则绿）。门禁 PASS。
