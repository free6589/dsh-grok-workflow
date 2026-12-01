# PR #79 判定书 — 不合（与当前 origin/main 冲突，需解决冲突后重审）

## 基本信息
- PR: #79 fix(a11y): expose invalid settings route inputs
- Head: 343d4bc7957cf2b13e35ce85b20564ee82231c81 (fix/a11y-settings-route-invalid-state-2026-12-01)
- Base: main（该 PR 真实 merge-base 23c2a8bc；合并窗口时 origin/main 已推进到 006dec86）
- 类型: bugfix/无障碍（模型为空/越界或路由无效时给输入控件加 `aria-invalid`）

## Diff 摘要
4 文件，+20/−0。核心: `src/client/settings-page.js`（及打包产物 `src/client/index.js`、`lib/client.js`）在模型 input/select 与并发上限 input 上按 `missingModel`/`badCap`/`invalid` 设置 `aria-invalid`。测试: `test/client.spec.ts` 新增 invalid 字段暴露断言。详见 diff.patch。

## CI 状态（远程）
- Node 22: pass 1m34s (run 46466145887)
- Node 24: pass 1m23s (run 46466145887)

## 隔离区门禁（红绿对照）
- typecheck: exit 0
- lint: exit 0，0 errors（18 warnings，全部为既有文件）
- spec: `vitest run test/client.spec.ts` → 160 passed
- 红: 还原源码至真实 base 23c2a8bc 后跑该 spec → 1 failed | 159 passed，失败点即目标回归测试（`aria-invalid` 缺失）；首红跑曾有 2 个额外失败，经核实为共享 .git 被并发 fetch 更新所致的基座色值漂移（与 #79 无关），用真实 base 重跑后红绿干净。
- 结论: 目标回归测试真实有效，代码质量门禁 PASS。详见 gate.md。

## 与 origin/main 冲突检查（基于 006dec86）
- GitHub 判定: mergeable CONFLICTING；mergeStateStatus DIRTY。
- 隔离区测试合并: exit 1，冲突在 `lib/client.js`、`src/client/index.js`、`src/client/settings-page.js`、`test/client.spec.ts`。
- 冲突性质: 当前 main 已并入多个 client/settings 相关 PR，设置页输入与打包产物改动区域重叠，需人工合并。
- 结论: **存在冲突，不可自动合并**。

## 判定
**不合（冲突）**。未合并。需作者 rebase 到当前 main（或冲突解决后推送新 head）再重新走审查。
