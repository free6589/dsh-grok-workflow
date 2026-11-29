# PR #52 审查证据目录（第二轮复核，2026-11-30T00:54–01:02 +08:00）

| 项 | 值 |
| --- | --- |
| 对象 | GitHub PR #52 `fix(progress): preserve active foreign-child rows at capacity` |
| 链接 | <https://github.com/free6589/dsh-grok-workflow/pull/52> |
| 分支 | `fix/external-child-capacity-eviction` → `main` |
| headRefOid | `ccabe66acc9b6cf14049d2945793d1701135c478`（本次实测，未变） |
| 基线 | `origin/main` = `55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e`；`git merge-base origin/main ccabe66a` = 同一提交 |
| 规模 | 5 文件，+127 / −6（`src/external.ts`、`test/external.spec.ts`、3 个 `lib/` 产物） |
| 判定 | **合**（见 `verdict.md`；与上一轮一致，但结论由本次重跑独立支撑） |
| 审查者 | agent-107（只审不合：未 merge、未 push、未 commit、未建分支、未改产品代码） |

## 1. 目录内容（八项齐备）

| 文件 | 内容 | 本轮时间戳 |
| --- | --- | --- |
| `README.md` | 本文件：目录索引与复核方法 | 2026-11-30 00:59:02 |
| `diff-review.md` | `src/external.ts` / `test/external.spec.ts` 逐段审读 + `lib/` 产物同步核对 | 2026-11-30 00:59:30 |
| `ci-status.md` | 本次 CI 查询时刻、`headRefOid`、Node 22/24 的 conclusion 与 run/job 标识 | 2026-11-30 01:00:11 |
| `gate.md` | 本次在隔离 worktree 内四条门禁的命令、退出码、输出尾部 | 2026-11-30 01:00:29 |
| `conflict-check.md` | merge-base、`git merge-tree --write-tree` 退出码与冲突结论 | 2026-11-30 01:00:39 |
| `verdict.md` | 判定书（首行结论「合」+ 6 条回指理由） | 2026-11-30 01:01:34 |
| `pr52.diff` | 本轮重新抓取的完整 diff（292 行，5 个 `diff --git`） | 2026-11-30 00:54 |
| `logs/` | 本轮全部原始输出 | 2026-11-30 00:54–00:58 |

## 2. `logs/` 内容对照

本轮（2026-11-30T00:54 之后产生，均带 banner 记录 cwd 与 head）：

| 文件 | 对应动作 | 关键结论 |
| --- | --- | --- |
| `gate-typecheck-005841.txt` | `npx tsc -p tsconfig.json --noEmit` | `TSC_EXIT=0`，零诊断 |
| `gate-lint-005528.txt` | `npm run lint` | `LINT_EXIT=0`，`16 warnings and 0 errors` |
| `gate-spec-005545.txt` | `npx vitest run test/external.spec.ts` | `SPEC_EXIT=0`，`19 passed (19)` |
| `gate-verify-lib-005557.txt` | `npm run verify:lib` | `VERIFYLIB_EXIT=0`，`357 files, byte-identical` |
| `neg-control-spec-on-base-005622.txt` | 基线 `55ea5e1` 覆盖 PR 的 spec 后同命令 | `NEGCTL_SPEC_EXIT=1`，`1 failed \| 18 passed` |
| `baseline-lint-005632.txt` | 基线 `55ea5e1` 原始 `npm run lint` | `BASE_LINT_EXIT=0`，`16 warnings and 0 errors`（与 PR 相同 → 新增 warning 0） |
| `gh-pr-checks-005439.txt` | `gh pr checks 52` | 两个检查均 `pass` |
| `pr-diff-err.txt` | `gh pr diff 52` 的 stderr | 空（无错误） |

`logs/prev-round-0045/` 是**上一轮（00:45）被取消的审查留下的旧日志**，仅作留档，不构成本次结论依据；本目录内所有结论均引用带本轮时间戳的 `logs/*-0055xx`/`0056xx` 文件。

## 3. 复核方法（与共享规程一致）

1. `gh pr view 52 --json …` + `gh pr checks 52` + `gh api …/actions/runs/46283844028` 取 head/CI 事实（时刻见 `ci-status.md`）。
2. `gh pr diff 52 > pr52.diff`；`git fetch origin pull/52/head:refs/pr-review/52 --no-tags` → `refs/pr-review/52` = `ccabe66a…`，与 `headRefOid` 一致。
3. 隔离：`git worktree add --detach /tmp/pr52-rev-B2Af ccabe66a…`，`node_modules` 软链主树。`package.json` / `package-lock.json` / `tsconfig.json` 在 `55ea5e1` 与 `ccabe66a` 之间零差异（`git diff --stat` 为空），故无需 `npm ci`。
4. 四条门禁全部在该 worktree 内执行，主树未跑 build/lint/tsc。
5. 负控：`/tmp/pr52-base-4kBT` = `55ea5e1` 的独立 worktree，把 PR 的 `test/external.spec.ts` 覆盖进去跑同一命令，结果 `1 failed | 18 passed`；随后 `git checkout -- test/external.spec.ts` 复原并跑基线 lint 做对照。
6. 冲突：`git merge-tree --write-tree origin/main ccabe66a…`（纯对象库计算，不碰工作区）。
7. 收尾：两个 worktree 均 `git worktree remove` 并删除 `/tmp` 目录，`git worktree list` 无本次残留（见 `verdict.md` §4）。

## 4. 与上一轮的差异说明

- 上一轮目录缺 `README.md`、`logs/`；本次补齐，并把旧日志移到 `logs/prev-round-0045/`。
- 上一轮结论「合」；本次**独立重跑后结论仍为「合」**，无一项实测与旧判定冲突（详见 `verdict.md` §3 的逐条对照）。
- 唯一与任务书文字不符的事实：任务书写「主树 `git rev-parse HEAD` 仍为 `55ea5e1`」，但本次会话开始时主树已处于 `1cc27b1`。该提交是 `00:50:44` 由另一会话产生的 docs-only 提交（仅 `.rsi/evidence/pending-requirements-2026-11-29.md`，+4 行），**不是本任务所为**，也未触及产品代码；`55ea5e1` 仍是 HEAD 的祖先且等于 `origin/main`。该事实在 `verdict.md` §4 如实记录。
