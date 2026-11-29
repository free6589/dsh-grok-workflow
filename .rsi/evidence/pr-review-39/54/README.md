# PR #54 审查证据（dispatcher 拒绝重复 block）

- 仓库：`/home/fish/projects_mine/dsh-grok-workflow`
- PR：<https://github.com/free6589/dsh-grok-workflow/pull/54>
- 标题：fix(dispatcher): refuse repeat block on already-blocked tasks
- head：`ba6136cc88785d45d118825223b72f7bf45ecd33`（`fix/refuse-mark-blocked-on-blocked-task`）
- base：`main` = `55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e`（= merge-base）
- 规模：7 文件 +53/−3
- 结论：**合**（见 `verdict.md`）
- 审查日：2026-11-30

## 目录内容

| 文件 | 内容 |
| --- | --- |
| `README.md` | 本文件：范围、环境、索引 |
| `diff-review.md` | `src/dispatcher/policy.ts` 与两个 spec 的逐段审读；4 个 `lib/dispatcher/policy.*` 产物与源码一致性；拒绝语义对既有调用方的影响 |
| `ci-status.md` | 远端 CI 两个 Node 版本的 conclusion、run/job 标识、查询时刻、与 headRefOid 的一致性 |
| `gate.md` | 隔离 worktree 内四条门禁的命令、退出码、输出尾部；以及负控（基线 + 本 PR 的 spec） |
| `conflict-check.md` | merge-base、`git merge-tree --write-tree origin/main ba6136cc…` 退出码与输出、冲突结论 |
| `verdict.md` | 判定：合／不合／需改 + 逐条回指证据 |
| `pr54.diff` | `gh pr diff 54` 原样输出（31,519 字节） |
| `logs/` | 全部原始输出：门禁日志、负控日志、`gh` 原始 JSON、merge-tree 输出 |

`logs/` 明细：

| 文件 | 用途 |
| --- | --- |
| `logs/gate-exit-codes.txt` | 本轮五条命令的退出码汇总 + 各自输出尾部 |
| `logs/gate-typecheck.txt` | `npx tsc -p tsconfig.json --noEmit` 全量输出（空 = 无诊断） |
| `logs/gate-lint.txt` | `npm run lint` 全量输出 |
| `logs/gate-spec.txt` | head 上两个 spec 的结果 |
| `logs/gate-verify-lib.txt` | `npm run verify:lib` 输出 |
| `logs/gate-spec-on-base.txt` | 负控：基线 src + 本 PR 的两个 spec |
| `logs/gate-spec-neighbors.txt` | 补跑：另外 5 个涉及 dispatcher/taskboard 的 spec |
| `logs/pr54-src-test.diff` | `git diff 55ea5e1 ba6136cc…` 的源码与测试部分（lib 产物除外，便于逐段读） |
| `logs/pr-view-raw.json` | `gh pr view 54 --json …` 原始输出 |
| `logs/pr-rollup-raw.json` | headRefOid + statusCheckRollup 原始 JSON |
| `logs/pr-checks.txt` | `gh pr checks 54` 原始输出 |
| `logs/ci-query.txt` | CI 查询时刻与退出码 |
| `logs/merge-base.txt` | 三个 SHA 与查询时刻 |
| `logs/merge-tree.out` / `.err` | merge-tree 的树 OID、退出码、stderr |

## 环境

| 项 | 值 |
| --- | --- |
| node | v26.8.1 |
| npm | 11.19.0 |
| git | 2.56（仓库内 `git --version` 由 ⑩ 规程给出，本轮只读使用） |
| vitest | v4.1.12（见 `logs/gate-spec.txt`） |
| head 隔离树 | `/tmp/pr54-Xt5FIp`（`git worktree add --detach ba6136cc…`，门禁前后 `git status --porcelain` 均为空） |
| 基线隔离树（负控） | `/tmp/pr54base-npf6jW`（`--detach 55ea5e1`，覆盖本 PR 的两个 spec 后运行） |
| 依赖来源 | 两棵隔离树均软链主树 `node_modules`；`package.json`、`package-lock.json` 与主树 sha256 完全一致（见 `gate.md`），故未 `npm ci` |

两棵隔离树出自我上一轮的同一 PR 审查（head 与基线对齐、无未提交改动），本轮复用前逐项复核过；收尾已删除，见 `gate.md` 的「收尾」一节。

## 只读边界

本轮没有 `merge`、`push`、`commit`、建分支，也没有改产品代码或 `package.json`；主树里的 typecheck/lint 一次都没跑，四条门禁全部在 `/tmp` 隔离树内执行。

开工时主树 `HEAD` 已是 `1cc27b1`（一条 docs 提交，`git log -1 --format=%ci` = 2026-11-30 00:50:44，早于本轮开工时刻 00:53:53），不是规程里写的 `55ea5e1`。这条提交不是本轮产生的：本轮没有执行任何写主树的 git 命令，`origin/main` 仍是 `55ea5e1`，主树工作区只有未跟踪的 `.rsi/evidence/*` 证据目录。判定书按实际观测写，未把这处偏差算作本 PR 的问题。

## 不在本轮范围

- 不产出 #53 等其他 PR 的判定（#53 仅作为「同域相邻改动」在 `diff-review.md` 里做了一处对照引用）。
- 不写合流步骤、不写发版建议。
- `.rsi/evidence/pr-54/pr54.diff`（31,519 字节）是上一轮留下的同一份 diff，位于本轮可写范围之外，原样保留未动；本轮副本写在 `pr54.diff`。
