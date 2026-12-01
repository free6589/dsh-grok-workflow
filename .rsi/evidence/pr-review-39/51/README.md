# PR #51 审查 — taskboard 活锁回收

**一句话结论：需改** — 主干修对了（活进程持有的老锁不再被抢），但同一处新策略把「锁内容读不出持有者」的锁改成永不回收且无上限，空锁文件有一条可复现的产生路径，需补有界兜底与对应用例。

## 元数据（本次实测）

| 项 | 值 |
|---|---|
| PR | #51 `fix(taskboard): do not reap locks owned by live processes` |
| head | `d26612e2a8573f9288df2544883f6c0a2e82b1c9`（分支 `fix/taskboard-live-lock-recovery`） |
| base | `origin/main` = `55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e` |
| 变更规模 | 5 文件 +57/−4 |
| mergeable / mergeStateStatus | MERGEABLE / CLEAN |
| 审查时刻 | 2026-11-30 01:44:49 – 01:48:00 (+08:00) |
| 门禁执行目录 | `/tmp/pr51-BGAyp0`（隔离 worktree，detached @ d26612e） |
| 负控执行目录 | `/tmp/pr51-base-uOwiIO`（隔离 worktree，detached @ 55ea5e1） |

## 证据文件

| 文件 | 内容 |
|---|---|
| [README.md](README.md) | 本索引 + 一句话结论 + 元数据 + 声明 |
| [verdict.md](verdict.md) | 判定书：首行「需改」，逐条理由回指本目录文件 |
| [diff-review.md](diff-review.md) | 逐文件改动意图与风险 + 与标题/描述一致性核对 |
| [gate.md](gate.md) | 四道门禁命令、退出码、输出尾部 |
| [ci-status.md](ci-status.md) | 每项 check 的 conclusion、run/job、查询时刻、headRefOid 一致性 |
| [conflict-check.md](conflict-check.md) | merge-base、merge-tree 退出码/输出/冲突结论 |
| [pr51.diff](pr51.diff) | `gh pr diff 51` 原始 diff（115 行） |
| [logs/](logs/) | 全部原始输出：typecheck / lint / spec / verify-lib / negctrl / 边界探针 / merge-tree / CI / env / exits |

## 声明

- **未 merge、未 push、未 commit、未建分支、未改产品代码或 `package.json`/`package-lock.json`。**
- 本 PR 的所有门禁与探针均在 `/tmp` 隔离 worktree 内执行，主树未跑 build/lint/tsc。
- 两个隔离 worktree（`/tmp/pr51-BGAyp0`、`/tmp/pr51-base-uOwiIO`）已在收尾时 `git worktree remove --force` 删除，`/tmp` 目录已清理。

## 隔离区处理

- 上一轮残留 `/tmp/pr51-MaABB6`：本轮开始时 `ls -ld /tmp/pr51*` 已不存在该目录（上一轮收尾时删除），故**未复用**；本轮新建 `BGAyp0`（head）与 `base-uOwiIO`（基线）两个隔离 worktree，结束后均已 `git worktree remove --force` 删除。
- 收尾后 `ls -ld /tmp/pr51*` 返回 `No such file or directory`，`/tmp` 下无任何 pr51 残留（含上一轮遗留的 `/tmp/pr51-merge-tree.out` 41 字节文件已一并清除）。

## 主树状态偏差（如实记录）

验收项要求 `git -C /home/fish/projects_mine/dsh-grok-workflow rev-parse HEAD` 仍为 `55ea5e1`，**实测为 `1cc27b12dcf25aabd427e5b113fdb02686216aab`**，不等于 `55ea5e1`。

- `1cc27b1` 是 `2026-11-30 00:50:44` 落在 `main` 上的 docs-only 提交（仅改 `.rsi/evidence/pending-requirements-2026-11-29.md`，+4 行），`git merge-base --is-ancestor 55ea5e1 1cc27b1` 为真，即本地 `main` 比 `origin/main` 多一个文档提交。
- 该提交时间早于本轮审查窗口（最早日志时刻 01:44:49），非本次审查产生；本次审查未做任何 commit。
- 按「绝不 git checkout/switch/reset 主树」约束，未回退该提交。
- 其余子项均成立：`git status --short` 仅 5 个未跟踪证据目录，无产品代码或 `package.json` 改动；`git branch -a` 无本次新建分支；`git log origin/main -1` 仍为 `55ea5e1`。

该偏差使验收项「HEAD 仍为 55ea5e1」的字面判断不成立，详见 [verdict.md](verdict.md) 与 [logs/env.txt](logs/env.txt)。
