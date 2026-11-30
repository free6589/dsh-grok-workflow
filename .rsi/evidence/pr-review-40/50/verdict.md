# PR #50 判定书 — 合（可合并）

## 基本信息
- PR: #50 fix(tool): render background admission receipts safely
- Head: 1d4a50172131895c0c956acde6067c95f473bc83 (fix/render-background-run-admission)
- Base: main（origin/main d42a9ece；当前 main tip d42a9ece）
- 类型: bugfix（工具渲染器不能处理后台受理回执）

## Diff 摘要
6 文件，+41/−13。核心: src/index.ts 渲染器从 `WorkflowReport` 改为接受 `BackgroundRunView`（可选 `.report`），无报告时输出运行中/无报告回退文本；同步 lib/index.js 产物。测试: test/plugin-lifecycle.spec.ts 新增“首要工具首结果即受理回执”断言；test/report-audit.spec.ts 的 render 助手改为包装 view。详见 diff.patch。

## CI 状态（远程）
- Node 22: pass 1m34s (run 46282423038)
- Node 24: pass 1m19s (run 46282423038)

## 隔离区门禁（红绿对照）
- typecheck: exit 0
- lint: exit 0，0 errors（17 warnings，全部为既有文件，本 PR 触碰文件无新增）
- spec: `vitest run test/report-audit.spec.ts test/plugin-lifecycle.spec.ts` → 32 passed
- 红: 仅还原 src/index.ts 至 base 后跑 plugin-lifecycle → 1 failed | 18 passed，失败点 `render src/index.ts:300`（正是修复的渲染器）
- 结论: 回归测试真实有效，门禁 PASS。详见 gate.md。

## 与 origin/main 冲突检查
- mergeable: MERGEABLE；mergeStateStatus: CLEAN（基于 main，baseRefOid 55ea5e1f 已含于当前 main）
- 无冲突。与 #58 不重叠文件（#50 触 src/index.ts；#58 触 src/checkpoint/*、src/command.ts）。

## 判定
**合**。执行 `gh pr merge 50 --merge`。
