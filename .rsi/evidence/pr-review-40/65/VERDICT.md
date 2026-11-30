# PR #65 判定书 — fix(loop): dispose session cleanup listeners on unload

- Branch: `fix/loop-listener-lifecycle` @ `0fea34ee0cd3f6c4d032bd4cba66ef338aa50efe`
- Base: `d42a9ece994939cb8e0d616c25a8fc8dd3420be7` (origin/main 基线)
- Reviewer 时间: 2026-11-30 23:30 +08:00
- **判定: 能合 → 已执行 `gh pr merge --merge`**

## 1. Diff 摘要
5 个文件, +36 / -7。

- `src/loop-surface.ts` — 把 `workspace/session-stop` / `workspace/session-archived` 两个
  清理监听器的注册包进 `ctx.effect?.(() => ...)`, 返回的 disposer 在 plugin 卸载时解除;
  避免 reload 后旧 handler 与当前实例重复处理同一事件。
- `lib/loop-surface.{js,js.map,d.ts.map}` — 生成 lib 已同步。
- `test/loop-surface.spec.ts` — `on` mock 改为 dispose 时删除监听器; 新增用例
  "removes session cleanup listeners when the plugin unloads"。

## 2. CI 状态
`gh pr checks 65`:
- Node 22: **pass** (1m35s) — https://github.com/free6589/dsh-grok-workflow/actions/runs/46436058550/job/141908223742
- Node 24: **pass** (1m39s) — https://github.com/free6589/dsh-grok-workflow/actions/runs/46436058550/job/141908224367

## 3. 隔离区门禁 (worktree `.tmp/prr40-XHJdvN/wt65`)
| 门禁 | 命令 | 结果 |
|---|---|---|
| typecheck | `npm run typecheck` | PASS (exit 0) |
| lint | `npm run lint` | PASS (0 errors / 16 pre-existing warnings) |
| verify:lib | `npm run verify:lib` | PASS (357 files, byte-identical) |
| spec (绿) | `npx vitest run test/loop-surface.spec.ts` | 22/22 PASS |
| 新增用例 (红) | 在基线 src 上跑 PR 测试文件 | **FAIL** (dispose 后监听器仍在) |

红绿对照: 基线 src 上新增用例失败(红), PR src 上通过(绿) — 用例确实锁定该缺陷。

## 4. 与 origin/main 冲突检查
检查时 origin/main 已前进到 `7eaeafb5`。`git merge-tree --write-tree origin/main 0fea34ee`
→ **NO CONFLICT (clean)**。

## 5. 结论
改动只影响 loop 清理监听器生命周期, 与 main 上新增改动无文件重叠; CI 绿, 本地门禁绿,
红绿对照成立, 与当前 main 无冲突。判定: 能合。

## 6. 合并结果
- **已合并** — `gh pr merge 65 --merge` 成功。
- state=MERGED, mergedAt=2026-11-30T15:35:09Z, mergeCommit=6a1b14f165b2
- 合并后 origin/main=6a1b14f1。
