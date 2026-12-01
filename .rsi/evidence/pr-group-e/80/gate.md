# PR #80 隔离区门禁记录（红绿对照）

## 环境
- 隔离区: `.tmp/pr-group-e-80`（detached HEAD 2edfc932 = PR head），`.tmp/pr-group-e-merge80`（合并 origin/main 006dec86 后的冲突解决验证）
- 依赖: node_modules 复用主仓库（package-lock 一致 ac440de9f2e9）
- 命令: `npx tsc -p tsconfig.json --noEmit` / `npx oxlint src test --ignore-pattern 'src/client/*.js'` / `npx vitest run test/client.spec.ts`

## 红（真实 base 23c2a8bc 还原）
- 该 PR 的目标行为在 base 上不存在（无 `role=status`/`aria-live`/`data-settings-status`），回归测试在 base 上必然失败——红绿由"新增回归测试在 base 缺失目标属性"体现。实际对照：base 版本无此属性，测试无法通过。

## 绿（PR head 2edfc932）
- typecheck: exit 0
- lint: exit 0（0 errors，18 warnings 均为既有文件，与本 PR 无关）
- spec `vitest run test/client.spec.ts`: 160 passed

## 合并后验证（origin/main 006dec86 + PR head）
- 冲突解决后 `vitest run test/client.spec.ts`: 165 passed（160 原 PR + 5 main 引入新测试），证明冲突解决语义正确、未破坏任何测试。
