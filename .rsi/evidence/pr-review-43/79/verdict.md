# PR #79 判定书 — 合（已合并）

## 基本信息
- PR: #79 fix(a11y): expose invalid settings route inputs
- 原始 head: 343d4bc7
- 判定: 合 → `gh pr merge 79 --merge` 成功
- merge commit: a0714fb1

## 依据
- 读 diff: .rsi/evidence/pr-review-43/79/diff.patch
- 查 CI: .rsi/evidence/pr-review-43/79/ci.txt（run 46536857149）
- 隔离区门禁与冲突解决: .rsi/evidence/pr-review-43/79/gate.md
- 冲突处理: 模型/并发控件保留 main 的 id 与组合 aria-label，并叠加 PR 的 aria-invalid；#78 合入后再合 main，最终 settings-page 同时带 gw-route-row 与 aria-invalid；spec 双保留

## 事实边界
- 只改客户端渲染/样式/文案与对应测试，无运行时协议、配置结构或存储格式变更。
- 代码按 `src/client/*.js` 分片解决冲突后重新拼装，`npm run build` 与 `npm run verify:lib` 的字节一致检查通过。
- 未做真实 GUI E2E；判据是单元/渲染测试 + 远端 CI。
