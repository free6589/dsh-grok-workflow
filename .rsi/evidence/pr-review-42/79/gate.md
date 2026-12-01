# PR #79 gate — 隔离区红绿对照

PR: fix(a11y): expose invalid settings route inputs
Head: 343d4bc7957cf2b13e35ce85b20564ee82231c81 (fix/a11y-settings-route-invalid-state-2026-12-01)
Base(审查基线): 23c2a8bc（该 PR 的真实 merge-base）；任务声明基线 4f40c49e
Isolation: git worktree at .tmp/iso-pr-d (detached, HEAD=origin/pr-79)，node_modules symlink。

## 绿（head 源码 + head 测试）
- typecheck: `npx tsc -p tsconfig.json --noEmit` → exit 0
- lint: `npx oxlint src test --ignore-pattern 'src/client/*.js'` → exit 0，0 errors（18 个既有 warning）
- spec: `npx vitest run test/client.spec.ts` → 1 文件，160 tests passed

## 红（还原源码到 base 23c2a8bc + head 测试）
- `git checkout 23c2a8bc -- src/client/index.js src/client/settings-page.js lib/client.js` 后跑 `npx vitest run test/client.spec.ts`
- 结果: 1 failed | 159 passed；失败点 `exposes invalid model and concurrency-cap fields to assistive technology` —— `aria-invalid` 缺失（期望 true），正是本 PR 引入的属性。
- 注: 首次红跑（还原到当时的本地 origin/main 引用）曾出现 3 failed，其中 2 个（switch 色值 `--dsw-alias-state-idle-primary`）为共享 .git 被并发 fetch 更新导致的基座漂移，与 #79 无关；用该 PR 真实 base 23c2a8bc 重跑后仅目标 1 项失败，红绿干净。

## 结论
回归测试真实有效（无修复则红，有修复则绿）。门禁 PASS。
