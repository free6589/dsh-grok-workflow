# PR #78 gate — 隔离区红绿对照

PR: fix(ui): wrap settings route rows on narrow screens
Head: 78907a31d61b12a6df66ffe338d75c397946ef72 (fix/ui-settings-route-mobile-wrap-2026-12-01)
Base(审查基线): 4f40c49e；实际合并窗口时 origin/main 已推进到 006dec86
Isolation: git worktree at .tmp/iso-pr-d (detached, HEAD=origin/pr-78)，node_modules symlink。

## 绿（head 源码 + head 测试）
- typecheck: `npx tsc -p tsconfig.json --noEmit` → exit 0
- lint: `npx oxlint src test --ignore-pattern 'src/client/*.js'` → exit 0，0 errors（18 个既有 warning）
- spec: `npx vitest run test/client.spec.ts` → 1 文件，160 tests passed

## 红（还原源码到 base + head 测试）
- `git checkout origin/main -- src/client/index.js src/client/settings-page.js src/client/styles.js lib/client.js`（origin/main 当时=4f40c49e）后跑 `npx vitest run test/client.spec.ts`
- 结果: 1 failed | 159 passed；失败点 `wraps provider/model route controls before they overflow a narrow settings panel` —— `AssertionError: expected undefined to be 'gw-route-row'`（无修复则路由行无响应式 class）。
- 复验: 用该 PR 真实 base 23c2a8bc 还原后重跑 → 同样 1 failed | 159 passed（仅目标测试红），红绿干净。

## 结论
回归测试真实有效（无修复则红，有修复则绿）。门禁 PASS（代码质量层面）。

## 冲突检查（合并前，基于 006dec86）
- GitHub 判定: mergeable CONFLICTING；mergeStateStatus DIRTY。
- 隔离区测试合并 `git merge origin/pr-78`（基于 006dec86）: exit 1，冲突在 `lib/client.js`、`src/client/index.js`、`src/client/settings-page.js`、`test/client.spec.ts`（UU），`src/client/styles.js` 无冲突。
- 冲突性质: 当前 main 已并入多个 client/settings 相关 PR（#67/#69/#70 等），与 #78 的源码改动区域重叠（设置页路由行 / 打包产物），需人工合并。

## 结论（门禁+冲突）
代码质量门禁 PASS，但**与当前 origin/main 冲突**，未合并。
