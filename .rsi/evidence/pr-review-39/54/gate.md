# 门禁记录 —— PR #54（隔离 worktree 内执行）

所有命令都在 `/tmp` 隔离树里跑，主树一次都没跑过 tsc/lint/build。原始输出全部在 `logs/`，汇总在 `logs/gate-exit-codes.txt`。

## 0. 环境与隔离

| 项 | 值 |
| --- | --- |
| node | v26.8.1 |
| npm | 11.19.0 |
| head 隔离树 | `/tmp/pr54-Xt5FIp`，`git worktree add --detach ba6136cc88785d45d118825223b72f7bf45ecd33` |
| head 校验 | `git -C /tmp/pr54-Xt5FIp rev-parse HEAD` = `ba6136cc88785d45d118825223b72f7bf45ecd33`；门禁前后 `git status --porcelain` 均 0 行 |
| 负控隔离树 | `/tmp/pr54base-npf6jW`，`--detach 55ea5e1`，覆盖本 PR 的两个 spec 后运行 |
| 依赖 | 两棵树都软链主树 `node_modules`；`package.json` sha256 `2ea9a51d…c74d`、`package-lock.json` sha256 `3147bbdb…25e4`，与主树逐字节相同，故不需要 `npm ci` |

两棵树是上一轮同一 PR 审查留下的残留，复用前按约束逐项复核：head 对齐（见上）、head 树工作区干净（0 行）、基线树唯一的改动就是本 PR 两个 spec 文件，且与 head 版本逐字节相同：

```
diff -q /tmp/pr54base-npf6jW/test/dispatcher.spec.ts       /tmp/pr54-Xt5FIp/test/dispatcher.spec.ts   → 无差异（退出 0）
diff -q /tmp/pr54base-npf6jW/test/dispatcher-board.spec.ts /tmp/pr54-Xt5FIp/test/dispatcher-board.spec.ts → 无差异（退出 0）
```

## 1. typecheck（head）

命令：`timeout 120 npx tsc -p tsconfig.json --noEmit`（cwd `/tmp/pr54-Xt5FIp`）

- 退出码：**0**
- 输出：空（`logs/gate-typecheck.txt` 零字节，无任何诊断）
- 日志：`logs/gate-typecheck.txt`

## 2. lint（head）

命令：`timeout 120 npm run lint`（cwd `/tmp/pr54-Xt5FIp`）

- 退出码：**0**
- 输出尾部：

```
Found 16 warnings and 0 errors.
Finished in 123ms on 228 files with 96 rules using 6 threads.
```

- 日志：`logs/gate-lint.txt`（全量，含 16 条 warning 的逐条位置；warning 与 PR 无关，例：`test/waves.spec.ts:249` 未使用变量）

## 3. 两个相关 spec（head）

命令：`timeout 120 npx vitest run test/dispatcher.spec.ts test/dispatcher-board.spec.ts`（cwd `/tmp/pr54-Xt5FIp`）

- 退出码：**0**
- 输出：

```
 RUN  v4.1.12 /tmp/pr54-Xt5FIp

 ✓ test/dispatcher.spec.ts (20 tests) 47ms
 ✓ test/dispatcher-board.spec.ts (5 tests) 33ms

 Test Files  2 passed (2)
      Tests  25 passed (25)
   Duration  581ms
```

- 日志：`logs/gate-spec.txt`

## 4. verify:lib（head）

命令：`timeout 120 npm run verify:lib`（cwd `/tmp/pr54-Xt5FIp`）

- 退出码：**0**
- 输出：

```
> dsh-grok-workflow@0.13.68 verify:lib
> node scripts/verify-lib.mjs

client bundle assembled: 479845 bytes → src/client/index.js
client bundle: 488449 bytes → lib/client.js
lib/ at ba6136c is the build of src/ at ba6136c (357 files, byte-identical)
```

- 结论：本 PR 带的 4 个 `lib/dispatcher/policy.*` 产物就是同一 commit 上 `src/` 的构建结果，357 个文件逐字节一致。
- 日志：`logs/gate-verify-lib.txt`

（这条命令会重写 `src/client/index.js` 与 `lib/client.js` 两个构建产物。它只发生在 `/tmp` 隔离树内，主树没有被动过——见 §7。）

## 5. 负控：基线 55ea5e1 + 本 PR 的 spec

命令：`timeout 120 npx vitest run test/dispatcher.spec.ts test/dispatcher-board.spec.ts`（cwd `/tmp/pr54base-npf6jW`，源码 = 基线，两个 spec = head 版本）

- 退出码：**1**
- 输出尾部：

```
 FAIL  test/dispatcher-board.spec.ts > DispatcherSession on the TaskBoard store > refuses a second mark-blocked on an already-blocked row without throwing or changing its reason
TaskboardError: task blocked-twice cannot block from status blocked
 ❯ src/taskboard/store.ts:392:15
 ❯ TaskboardStore.withLock src/taskboard/store.ts:539:16
 ❯ DispatcherSession.applyEffect src/dispatcher/session.ts:446:7
 ❯ DispatcherSession.handle src/dispatcher/session.ts:324:7
 ❯ test/dispatcher-board.spec.ts:123:20

 FAIL  test/dispatcher.spec.ts > dispatcher whitelist (four allowed operations) > refuses to mark an already-blocked task again
AssertionError: expected true to be false

 Test Files  2 failed (2)
      Tests  2 failed | 23 passed (25)
```

分别写明：

| spec | 新用例 | 基线结果 |
| --- | --- | --- |
| `test/dispatcher.spec.ts` | `refuses to mark an already-blocked task again` | **失败**：基线策略放行，`decision.ok` 是 `true`，断言 `toBe(false)` 不成立 |
| `test/dispatcher-board.spec.ts` | `refuses a second mark-blocked on an already-blocked row without throwing or changing its reason` | **失败**：抛 `TaskboardError: task blocked-twice cannot block from status blocked`（存储层 `blockTask` 只接受 `in_progress`） |

两条新用例都是「新行为才绿」的真回归；其余 23 条在基线与 head 上都绿，说明这次改动没有顺带改变别的语义。

- 日志：`logs/gate-spec-on-base.txt`

## 6. 补跑：另外 5 个沾边的 spec（head）

命令：`timeout 120 npx vitest run test/board-reader.spec.ts test/heartbeat-identity.spec.ts test/loop-brakes.spec.ts test/block-tools.spec.ts test/taskboard.spec.ts`（cwd `/tmp/pr54-Xt5FIp`）

- 退出码：**0**
- 输出尾部：

```
 ✓ test/taskboard.spec.ts (26 tests) 723ms
 ✓ test/block-tools.spec.ts (31 tests) 615ms
 ✓ test/loop-brakes.spec.ts (33 tests) 77ms
 ✓ test/board-reader.spec.ts (2 tests) 20ms
 ✓ test/heartbeat-identity.spec.ts (16 tests) 24ms

 Test Files  5 passed (5)
      Tests  108 passed (108)
```

- 目的：这 5 个 spec 是仓库内除两个 dispatcher spec 外仅有的会碰到 dispatcher/taskboard 的测试，用来在本地确认「拒绝语义变更没波及邻接行为」，不必只依赖远端 CI。
- 日志：`logs/gate-spec-neighbors.txt`

## 7. 收尾

- 两棵隔离 worktree 已 `git worktree remove`，`/tmp/pr54-Xt5FIp`、`/tmp/pr54base-npf6jW` 目录已删除，`git worktree list` 不再列出它们（明细见 `verdict.md` 的收尾条目）。
- 主树：`git rev-parse HEAD` 与 `git status --short` 的实际值见 `verdict.md`；本轮未在主树执行任何写操作。
