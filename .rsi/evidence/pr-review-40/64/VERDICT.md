# PR #64 判定书 — fix(update): serialize concurrent plugin installs

- Branch: `fix/update-install-concurrency` @ `55abffa91b04db5a8125e0f2bae5e80d472c5527`
- Base: `d42a9ece994939cb8e0d616c25a8fc8dd3420be7` (origin/main 基线)
- Reviewer 时间: 2026-11-30 23:30 +08:00
- **判定: 不能合 → 保持 OPEN, 退回作者**

## 1. Diff 摘要
5 个文件, +181 / -80。

- `src/update-surface.ts` — 新增 `updateInstallLocks` (WeakMap) 与 `withUpdateInstallLock()`
  (基于 promise 链的每 manager 串行锁), 将 update 路由的 read→install→read-back→rollback
  事务包进锁内。
- `test/update-surface.spec.ts` — 新增并发 install 串行化用例。
- `lib/update-surface.{js,js.map,d.ts.map}` — 生成 lib 已提交, **但内容错误(见 §3)**。

## 2. CI 状态
`gh pr checks 64`:
- Node 22: **fail** (24s) — https://github.com/free6589/dsh-grok-workflow/actions/runs/46436684583/job/141910442402
- Node 24: **fail** (25s) — https://github.com/free6589/dsh-grok-workflow/actions/runs/46436684583/job/141910441750

失败步骤: `git diff --exit-code -- lib/`(build 之后)。失败日志显示提交的
`lib/update-surface.js` 与重新 build 的结果不一致(多一个 `}`)。

## 3. 隔离区门禁 (worktree `.tmp/prr40-XHJdvN/wt64`)
| 门禁 | 命令 | 结果 |
|---|---|---|
| typecheck | `npm run typecheck` | PASS (exit 0) |
| lint | `npm run lint` | PASS (0 errors / 16 pre-existing warnings) |
| verify:lib | `npm run verify:lib` | **FAIL** — `differs from its own build: update-surface.js` |
| spec (绿) | `npx vitest run test/update-surface.spec.ts` | 30/30 PASS |
| 新增用例 (红) | 在基线 src 上跑 PR 测试文件 | PASS(未变红 — 见下) |

**提交的 `lib/update-surface.js` 是语法错误**: `node --check` 报
`SyntaxError: Unexpected identifier 'updateInstallLocks'` — 锁函数和 `updateInstallLocks`
常量被误插进 `UpdateError` 类体内(class body 不允许 `const`/函数声明)。该缺陷被 CI 的
`git diff --exit-code -- lib/` 与本地 `verify:lib` 双重抓到。

新增用例在基线 src 上 **未变红**(同样通过): 由于路由顶部 `await readInstalledRow` 让出,
第二次请求在检查点前尚未进入 `installBundle`, 基线与修复版在该断言点行为一致 —— 该用例
不区分修复前后, 属测试设计缺陷(次要), 不构成合并障碍。

## 4. 与 origin/main 冲突检查
检查时 origin/main 已前进到 `7eaeafb5`。**#61 已合并进 main 并修改了同一组文件**
(`src/update-surface.ts`, `lib/update-surface.*`, `test/update-surface.spec.ts`)。
`git merge-tree --write-tree origin/main 55abffa9` → **CONFLICT**, 冲突文件:
`src/update-surface.ts`, `lib/update-surface.js`, `lib/update-surface.js.map`,
`lib/update-surface.d.ts.map`, `test/update-surface.spec.ts`。

## 5. 结论
两个独立阻塞点:
1. **CI 失败 + lib 产物失效**: 提交的 `lib/update-surface.js` 与 `src/` 不一致, 且是
   SyntaxError(锁逻辑被插进类体)。合并后插件加载 `lib/update-surface.js` 会直接崩。
2. **与当前 origin/main 冲突**: 基线后 main 前进了 6 个 PR, #61 动了同一组文件, 现冲突。

要求作者: rebase 到当前 main → 重新 `npm run build` 并把正确的 `lib/` 一并提交 →
重新跑 CI 到绿 → 重新提交审查。判定: 不能合, 保持 OPEN。

## 6. 复核(合并后)
- 合并 #63/#65 后 origin/main=6a1b14f1; #64 仍为 OPEN。
- 再跑 `git merge-tree --write-tree origin/main 55abffa9` → 仍 **CONFLICT**(#63/#65 不触碰 update-surface, 冲突仅来自 #61 已合入 main)。
- 主树/线上未被污染: 未 force-push, 未挪 tag, 隔离区之外仅写 `.rsi/evidence/`。
