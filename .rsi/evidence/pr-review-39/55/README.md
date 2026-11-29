# PR #55 审查证据（fix/retain-live-external-run-state）

审查对象：GitHub PR #55 `fix(progress): retain live parent run state under cache pressure`
base `main` @ `55ea5e1`，head `300440534afc6c1f0cdfde2bd1962df32f4a2277`（12 个提交，10 文件 +117/−8）。
审查时刻：2026-11-30 01:02–01:09 +08:00。只读审查，未 merge / 未 push / 未 commit / 未改产品代码。

## 结论

`verdict.md` 首行：**合**。代码与行为、门禁、CI、冲突四项均成立，负控证明新增用例锁住了目标行为；两条残留风险（全活跃不淘汰导致缓存可超 64、open 列表上限 8 与 pin 判据的耦合）已写入 `verdict.md`，不构成阻塞。文档类改动随代码同 PR 合入，符合本仓 `AGENTS.md` §6 的记忆更新约定；四个记忆文件沿用仓库既有的「反斜杠 n 单行」写法，属既有问题而非本 PR 引入。

## 方法（九步，逐条对应共享规程）

1. `gh pr view 55 --json ...` 取元数据两次（01:02:19、01:06:35），实测 `isDraft=false`。→ `ci-status.md`
2. `gh pr diff 55` 落盘 `pr55.diff`（222 行）；`git fetch origin pull/55/head:refs/pr-review/55` 成功，`git rev-parse refs/pr-review/55` 与 API 的 headRefOid 一致。→ `diff-review.md`
3. 隔离：`mktemp -d /tmp/pr55-XXXX` → `/tmp/pr55-HMlA`；`git worktree add --detach` 到 head；软链主树 `node_modules`。head 与基线的 `package.json` 同为 blob `0d8665f7`，故按规程不跑 `npm ci`。
4. 门禁在 `/tmp/pr55-HMlA` 内跑四项，原始输出落 `logs/`。跑完 `git status --short` 为空，隔离树未被门禁改写。→ `gate.md`
5. 负控：另建基线 worktree `/tmp/pr55-base-4qdV`（detach `55ea5e1`），覆盖 PR 的 `test/external.spec.ts` 后跑同一命令，1 failed | 18 passed，失败断言与 PR 所述一致。→ `logs/negative-control.log`、`verdict.md`
6. CI：`gh pr checks 55` + `statusCheckRollup`，并回溯 PR 证据里引用的两个历史 run。→ `ci-status.md`
7. 冲突：`git merge-tree --write-tree origin/main <head>` 退出码 0。→ `conflict-check.md`
8. 审读 diff 的代码、测试、lib 产物与 5 个文档/证据文件。→ `diff-review.md`
9. 收尾删除自己建的两个 worktree 与 `/tmp` 目录，`git worktree list` 无本次残留。

## 文件清单（八项齐备）

| 文件 | 内容 |
| --- | --- |
| `README.md` | 本文件：对象、结论、方法、清单 |
| `diff-review.md` | 10 个文件逐个审读，含 docs/.rsi 是否可接受的判断与 #52 对照 |
| `ci-status.md` | 查询时刻、isDraft 实测值、headRefOid、Node 22/24 的 run/job 与结论 |
| `gate.md` | 隔离 worktree 内四项命令、退出码、输出尾部 |
| `conflict-check.md` | merge-base、merge-tree 退出码与输出、冲突结论 |
| `verdict.md` | 首行 合/不合/需改 + 逐条回指本目录文件的理由 |
| `pr55.diff` | `gh pr diff 55` 原始 222 行 |
| `logs/` | tsc、lint、vitest、verify:lib、负控、CI、merge-tree 原始输出 |

## 真实状态标记

- 代码行为、门禁、负控、CI、冲突：`CONFIRMED`（本机实跑或 API 实测，见对应文件与 `logs/`）。
- 全量 `npm test`、隔离 DSH profile / 真机 soak：`NOT_RUN`（本任务只审不合，且不在主树跑全量门禁；远端 CI 已跑 `npm test`）。
- 任务书「#55 是 draft」：**与 API 不符**，实测 `isDraft=false`；同批的 #56 在 01:08:36 查询同样为 `false`，所以「真正的 draft 是 #56」这句也未获证实。差异与影响见 `ci-status.md` §3、`verdict.md` 单列行。

## 与任务书的两处偏差（如实记录）

1. `isDraft`：任务书写 draft，API 返回 false。以 API 为准，未按 draft 口径编造状态。
2. 主树 HEAD：验收条写「仍为 55ea5e1」，实测 `git rev-parse HEAD` = `1cc27b12dcf25aabd427e5b113fdb02686216aab`，比 `55ea5e1` 多一个**只改文档**的提交 `docs(requirements): §13规划工钉错模型已修+宿主渲染崩待适配`（作者 fish，时间 2026-11-30 00:50:44，仅改 `.rsi/evidence/pending-requirements-2026-11-29.md` 4 行，无产品代码、无 package.json）。该提交早于本次审查（01:02 开始），非本次审查所写；本次除 `.rsi/evidence/pr-review-39/55/` 与 `/tmp` 隔离目录外未写任何路径。冲突检查因此仍按共享规程以 `origin/main`=`55ea5e1` 为基准，并额外对 `1cc27b1` 复跑一次（同样无冲突，见 `conflict-check.md`）。

## 收尾核对（2026-11-30T01:12 前后实测）

```
$ git worktree list
/home/fish/projects_mine/dsh-grok-workflow                                    1cc27b1 [main]
/home/fish/projects_mine/dsh-grok-workflow/.agents/worktrees/fix-resume-reuse fe6d631 [fix/resume-reuse]
/home/fish/projects_mine/dsh-grok-workflow/.tmp/wt-c1-28                      ad2067e [fix/c1-staleless-28]
/tmp/pr52-vrf-rev-Kcfh                                                        ccabe66 (detached HEAD)

$ git rev-parse HEAD
1cc27b12dcf25aabd427e5b113fdb02686216aab

$ git status --short
?? .rsi/evidence/pr-51/
?? .rsi/evidence/pr-52/
?? .rsi/evidence/pr-53/
?? .rsi/evidence/pr-54/
?? .rsi/evidence/pr-review-39/

$ git branch -a | grep -iE 'pr55|pr-review'
（无输出）
```

本次建的两个 worktree（`/tmp/pr55-HMlA`、`/tmp/pr55-base-4qdV`）已 `git worktree remove --force` 并删除目录，`git worktree list` 里没有它们；`/tmp/pr55-*` 临时文件也已清理。列表里剩下的 `.agents/worktrees/fix-resume-reuse`、`.tmp/wt-c1-28`、`/tmp/pr52-vrf-rev-Kcfh` 都不是本次创建的，未触碰。`git branch -a` 无新增分支；只新增了一个取 PR head 用的 ref `refs/pr-review/55`（与同批 `refs/pr-review/52`、`/54` 同形，不是分支）。

产品代码与 `package.json` 零改动：`git status --short` 只有未跟踪的证据目录，没有 `src/`、`lib/`、`test/`、`package.json` 的条目。

## 红线自查

- 未 merge / push / commit / 建分支；未改产品代码、文档、`package.json`。
- 未在主树跑 build/lint/tsc；四项门禁全部在 `/tmp/pr55-HMlA` 内。
- 未写入 `.rsi/evidence/pr-51..pr-54/`、`.agents/worktrees/*`、`.tmp/wt-c1-28`。
- 未触碰 live profile，未重启任何服务。
