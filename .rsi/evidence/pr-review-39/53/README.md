# PR #53 审查证据索引

- 仓库：`free6589/dsh-grok-workflow`（本地 `/home/fish/projects_mine/dsh-grok-workflow`）
- PR：<https://github.com/free6589/dsh-grok-workflow/pull/53> — `fix(block-intake): bound retained previews across sessions`
- 分支：`fix/bound-global-block-previews` → `main`
- head：`bd852a6465bca84130f8bf56233ff4c686547bad`
- base：`55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e`（= `origin/main` = `merge-base`）
- 规模：10 文件，+59 / −4（7 个 `lib/` 生成产物 + 2 个 `src/` 文件 + 1 个 `test/` 文件）
- 本轮重跑时间：2026-11-30T01:39–01:46 +08:00（第二次执行；结论只采信本轮新输出）

## 八项证据

| # | 文件 | 内容 |
| - | --- | --- |
| 1 | `README.md` | 本索引与本轮重跑摘要 |
| 2 | `diff-review.md` | 改动文件清单、逐处意图、语义与安全审查、`lib/` 一致性 |
| 3 | `ci-status.md` | CI 查询时刻、run/job 标识、`headRefOid` 一致性、Node 22/24 结论 |
| 4 | `gate.md` | 隔离 worktree 内四条门禁的命令、退出码、输出尾部；负控结果 |
| 5 | `conflict-check.md` | `merge-base`、`git merge-tree --write-tree` 退出码与输出、冲突结论、主树状态、清理确认 |
| 6 | `verdict.md` | 结论「合」+ 逐条回指本目录证据的判定理由 |
| 7 | `pr53.diff` | `gh pr diff 53` 原文（171 行，52944 字节） |
| 8 | `logs/` | 本轮重跑的原始输出（含 `attempt-1/`、`prev-round/` 两份历史归档） |

## 本轮重跑摘要（全部为本轮新输出）

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| typecheck | `npx tsc -p tsconfig.json --noEmit` | 退出 0，无诊断 |
| lint | `npm run lint` | 退出 0，16 warnings / 0 errors |
| 相关 spec | `npx vitest run test/block-preview.spec.ts` | 退出 0，96 passed |
| lib 一致性 | `npm run verify:lib` | 退出 0，357 文件逐字节一致 |
| 负控 | base `55ea5e1` 覆盖 PR spec 后跑同一 spec | 退出 1，1 failed / 95 passed |
| 冲突 | `git merge-tree --write-tree origin/main bd852a6` | 退出 0，无冲突（tree `e1c1a51…`） |

原始输出见 `logs/typecheck.log`、`logs/lint.log`、`logs/spec-pr-head.log`、
`logs/verify-lib.log`、`logs/spec-negctrl-base.log`、`logs/merge-tree.out`。

四道门禁与负控均在 head worktree `/tmp/pr53-wt.5HWe0q/repo` 与 base worktree
`/tmp/pr53-base.vkCkID/repo` 内执行，`node_modules` 软链回主树；主树未执行任何
build/lint/tsc。

## 隔离与收尾

- 隔离 worktree：`/tmp/pr53-wt.5HWe0q/repo`（head `bd852a6`）、`/tmp/pr53-base.vkCkID/repo`
  （base `55ea5e1`），由 `git worktree add --detach` 创建。
- 收尾：两个 worktree 已 `git worktree remove --force`（两条命令 `rc=0`），父目录与
  `/tmp/pr53-paths.txt` 已删除，`ls -d /tmp/pr53*` 报 No such file，`git worktree list`
  无 PR53 项（`logs/cleanup.txt`）。
- 主树：未 merge、未 push、未 commit、未建分支；产品代码与依赖清单相对
  `origin/main` 零改动，本次审查只写本证据目录。主树 HEAD 的偏移（`1cc27b1`，另一会话的
  纯文档提交）与核对方式见 `conflict-check.md` §4。
