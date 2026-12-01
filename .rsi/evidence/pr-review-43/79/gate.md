# PR #79 gate — 隔离区门禁（typecheck + lint + 相关 spec）

PR: fix(a11y): expose invalid settings route inputs
Head: 343d4bc7 (origin/fix/...)
隔离区: git worktree `.tmp/iso-pr-43/w79`（detached，node_modules 由主仓 symlink）

## 冲突与解决
- 冲突文件: lib/client.js, src/client/index.js, src/client/settings-page.js（3 处）, test/client.spec.ts（两轮）
- 解决方式: 模型/并发控件保留 main 的 id 与组合 aria-label，并叠加 PR 的 aria-invalid；#78 合入后再合 main，最终 settings-page 同时带 gw-route-row 与 aria-invalid；spec 双保留
- 解决后按 `scripts/assemble-client.mjs` 重新拼装 `src/client/index.js` 并复制到 `lib/client.js`，`npm run build` 通过（拼装字节一致检查通过）。

## 门禁结果（隔离区实跑）
npx tsc -p tsconfig.json --noEmit = 0；npx oxlint src test --ignore-pattern "src/client/*.js" = 0 errors / 20 warnings；npx vitest run test/client.spec.ts = 168 passed

## 远端 CI（更新后的 head）
Node 22	pass	1m36s	https://github.com/free6589/dsh-grok-workflow/actions/runs/46536857149/job/142264966719	
Node 24	pass	1m23s	https://github.com/free6589/dsh-grok-workflow/actions/runs/46536857149/job/142264967141

## 结论
门禁 PASS（typecheck 0 / lint 0 errors / 目标 spec 全绿），CI 双 Node 通过，判定合。
