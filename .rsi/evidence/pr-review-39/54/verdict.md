合

# 判定 —— PR #54（refuse repeat block on already-blocked tasks）

head `ba6136cc88785d45d118825223b72f7bf45ecd33` → `main`（`55ea5e1`），7 文件 +53/−3。判定依据全部为本轮实测，逐条回指同目录文件。

## 理由一：四条门禁在隔离树内全绿，主树没碰过一次编译器

`/tmp/pr54-Xt5FIp`（`--detach ba6136cc…`，门禁前后工作区 0 行改动）内依次执行：

| 命令 | 退出码 | 证据 |
| --- | --- | --- |
| `npx tsc -p tsconfig.json --noEmit` | 0（零诊断） | `gate.md` §1、`logs/gate-typecheck.txt`、`logs/gate-exit-codes.txt` |
| `npm run lint` | 0（16 warnings / 0 errors） | `gate.md` §2、`logs/gate-lint.txt` |
| `npx vitest run test/dispatcher.spec.ts test/dispatcher-board.spec.ts` | 0（2 文件 / 25 用例全过） | `gate.md` §3、`logs/gate-spec.txt` |
| `npm run verify:lib` | 0（357 文件逐字节一致） | `gate.md` §4、`logs/gate-verify-lib.txt` |

另补跑 5 个会碰到 dispatcher/taskboard 的邻接 spec，108 用例全过（`gate.md` §6、`logs/gate-spec-neighbors.txt`），用来在本地确认这次拒绝语义变更没波及邻接行为。

## 理由二：负控说明新用例真锁住了目标行为，而且旧行为比 PR 描述更糟

把本 PR 的两个 spec 覆盖到基线 `55ea5e1` 的独立树（两个文件与 head 版本逐字节相同，见 `gate.md` §0）后跑同一命令：退出码 1，两个 spec **各红一条新用例**，其余 23 条照旧绿（`gate.md` §5、`logs/gate-spec-on-base.txt`）。

- `dispatcher.spec.ts` 的新用例在基线上读到 `ok === true`（旧策略放行），
- `dispatcher-board.spec.ts` 的新用例在基线上直接抛 `TaskboardError: task blocked-twice cannot block from status blocked`。

第二条尤其关键：**旧行为不是「覆盖写」，是从 `handleDispatcherIntent` 抛异常**（`session.handle` 对 `applyEffect` 没有 try/catch，`blockTask` 只接受 `in_progress`）。所以这次改动实为「抛 → 结构化拒绝」，比 PR 描述里的「覆盖写 → 拒绝」更安全：没有既有调用方在依赖一个从来没成功过的写。详细栈与逐行读法见 `diff-review.md` §2.1、§5。

## 理由三：拒绝语义不会破坏既有调用方，且出路是真的

`mark-blocked` 的全部出现都在 `src/dispatcher/` 内部；`src/` 下没有别的文件 import 它；插件对外入口 `lib/index.js` 里 `dispatcher` 出现 0 次，`src/index.ts` 里也没有；`package.json` 的 `exports` 只开 `.` 与 `./client`，外部拿不到 `lib/dispatcher/policy.js` 这条深层路径。能观察到这条拒绝的只有仓库内两个 spec。

新路径是返回 `{ ok: false, code: 'invalid:already-blocked', message }`，不抛；拒绝发生在 `applyEffect` 之前，所以一次写都没发生，原 `blockedReason` 原样保留（`dispatcher-board.spec.ts` 的新用例就断言 `blockedReason: 'first reason'`）。消息给的出路 `use reassign` 是通的：session 的 reassign 分支对 blocked/failed 行先 requeue 再 assign，基线里就有用例钉着这条路并且本轮跑绿。判读细节见 `diff-review.md` §2.2、§2.3。

## 理由四：CI 两个 Node 版本都是 SUCCESS，且与本地 diff 是同一个 commit

2026-11-30T00:57:39+08:00 查询：Node 22 与 Node 24 均 `COMPLETED / SUCCESS`，同属 run 46285003351（job 141415517195 / 141415517454）；`statusCheckRollup` 返回的 headRefOid、`gh pr view` 的 headRefOid、本地 `refs/pr-review/54` 三者都是 `ba6136cc88785d45d118825223b72f7bf45ecd33`。见 `ci-status.md`、`logs/pr-rollup-raw.json`、`logs/pr-checks.txt`。

## 理由五：与 origin/main 无冲突

`git merge-tree --write-tree origin/main ba6136cc…` 退出码 0，stdout 只有一个树 OID `ea38e316caa1e032659b4633702bd1c1f8dc6a4e`，stderr 空，无冲突路径；merge-base 就是 `origin/main`（`55ea5e1`）本身。与 `gh` 的 `MERGEABLE / CLEAN` 一致。见 `conflict-check.md`、`logs/merge-tree.out`、`logs/merge-tree.err`。

## 理由六：4 个 lib 产物与源码同源同版

`policy.d.ts` 把新码加进 `DispatcherRefusalCode` 联合，`policy.js` 第 207 行起就是编译后的同形守卫，两个 `.map` 跟随偏移；`verify:lib` 报 `lib/ at ba6136c is the build of src/ at ba6136c (357 files, byte-identical)`，所以不是手改产物。见 `diff-review.md` §6、`logs/gate-verify-lib.txt`。

## 记录在案、不影响判定

1. 拒绝消息对底层是 `failed` 的行也说 "already blocked"（`board-reader.ts` 把 `failed` 读成 dispatcher 的 `blocked`）。给出的出路对 `failed` 同样有效，只是用词被 dispatcher 的两词汇表限制住，属既有词汇问题，非本次引入。见 `diff-review.md` §7 第 1 条。
2. PR 没写 `CHANGELOG.md`。本仓库是发版时统一写（`[Unreleased]` 段由 release 提交成文，同批的 #53 也只动 `src/block/*` 等，无 changelog）。按惯例不算缺件；提醒发版写 changelog 时别漏这条行为可见的修复。见 `diff-review.md` §7 第 2 条。

## 只读边界与收尾（实际观测）

- 主树 `HEAD` = `1cc27b12dcf25aabd427e5b113fdb02686216aab`。开工时它就已经是这条（`git log -1 --format=%ci` = 2026-11-30 00:50:44，早于本轮 00:53:53），是一条 `docs(requirements)` 提交，不是本轮产生；`origin/main` 仍是 `55ea5e1`。与规程里写的「HEAD 应为 55ea5e1」有偏差，如实记录，不计入本 PR。
- `git status --short` 只有未跟踪的 `.rsi/evidence/` 目录（本轮写的是其中的 `pr-review-39/54/`），无产品代码、无 `package.json`、无 `package-lock.json` 改动。
- `git branch -a` 没有本次新建的分支；只多了一个取材用的本地 ref `refs/pr-review/54`（规程 ② 的 fetch 产物，不是分支，不进 `git branch -a`）。
- 收尾：`git worktree remove --force /tmp/pr54-Xt5FIp` 退出 0、`git worktree remove --force /tmp/pr54base-npf6jW` 退出 0，上一轮遗留的 `/tmp/pr54-*.log` 与本轮脚本 `/tmp/pr54-run-gates.sh` 已删；`ls -d /tmp/pr54*` 无结果，`git worktree list` 里 PR54 相关条目已消失（只剩他人的 `.agents/worktrees/fix-resume-reuse`、`.tmp/wt-c1-28` 与 `/tmp/pr51-*`、`/tmp/pr52-*`，均未动）。
- 本轮未 merge、未 push、未 commit、未建分支、未改产品代码，也未在主树跑任何 build/lint/tsc。

## 结论

**合。** 门禁全绿、CI 双版本绿、无冲突、负控证明新用例锁住目标行为、拒绝语义不破坏调用方且改动本身修掉了一个真实的抛错路径。
