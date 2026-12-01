# PR #52 CI 状态（本轮查询，2026-11-30）

## 1. 查询时刻与命令

| 时刻（+08:00） | 命令 | 结果 |
| --- | --- | --- |
| 2026-11-30T00:54:24 | `gh pr view 52 --json number,title,isDraft,headRefOid,headRefName,baseRefName,mergeable,mergeStateStatus,additions,deletions,changedFiles,statusCheckRollup,url` | 见 §2 |
| 2026-11-30T00:54:39 | `gh pr checks 52` | 见 §3（原始输出 `logs/gh-pr-checks-005439.txt`） |
| 2026-11-30T00:58:17 | `gh api repos/free6589/dsh-grok-workflow/actions/runs/46283844028 --jq '{…}'` | 见 §4（核对 run 的 head_sha） |

## 2. PR 元数据

| 字段 | 值 |
| --- | --- |
| number / title | 52 / `fix(progress): preserve active foreign-child rows at capacity` |
| headRefOid | `ccabe66acc9b6cf14049d2945793d1701135c478` |
| headRefName → baseRefName | `fix/external-child-capacity-eviction` → `main` |
| isDraft | `false` |
| mergeable / mergeStateStatus | `MERGEABLE` / `CLEAN` |
| additions / deletions / changedFiles | 127 / 6 / 5 |
| url | <https://github.com/free6589/dsh-grok-workflow/pull/52> |

本地旁证：`git fetch origin pull/52/head:refs/pr-review/52 --no-tags` 后 `git rev-parse refs/pr-review/52` = `ccabe66acc9b6cf14049d2945793d1701135c478`，与 `headRefOid` 一致。→ CONFIRMED

## 3. 检查结论（全部为右项，无 pending / 无 skipped / 无 failure）

```
Node 22	pass	1m35s	https://github.com/free6589/dsh-grok-workflow/actions/runs/46283844028/job/141411850075
Node 24	pass	1m29s	https://github.com/free6589/dsh-grok-workflow/actions/runs/46283844028/job/141411849898
```

`statusCheckRollup` 明细：

| 检查 | 类型 | status | conclusion | workflow | run | job | startedAt → completedAt (UTC) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Node 22 | CheckRun | COMPLETED | `SUCCESS` | CI | 46283844028 | 141411850075 | 2026-11-29T16:24:37Z → 16:26:12Z |
| Node 24 | CheckRun | COMPLETED | `SUCCESS` | CI | 46283844028 | 141411849898 | 2026-11-29T16:24:36Z → 16:26:05Z |

→ CONFIRMED（两个 Node 版本均通过）

## 4. run 与 head 的一致性核对

`gh api …/actions/runs/46283844028` 返回：

```
{"conclusion":"success","created_at":"2026-11-29T16:24:34Z","event":"pull_request",
 "head_branch":"fix/external-child-capacity-eviction",
 "head_sha":"ccabe66acc9b6cf14049d2945793d1701135c478",
 "id":46283844028,"name":"CI","status":"completed","workflow_id":395694088}
```

- run 的 `head_sha` = `ccabe66a…`，与 PR 当前 `headRefOid` **完全一致** → 通过的 CI 就是当前 head 的 CI，不是旧提交的遗留绿灯。→ CONFIRMED
- run 事件为 `pull_request`、分支名与 PR head 分支一致、`status: completed` / `conclusion: success`。→ CONFIRMED
- 检查创建于 2026-11-29T16:24Z（= 2026-11-30 00:24 +08:00），早于本轮查询约 30 分钟；head 自那时以来未变（`headRefOid` 仍为 `ccabe66a`），故该绿灯仍对应当前 head。→ CONFIRMED

## 5. 未执行项

- 未触发 `gh run rerun`、未重新 dispatch CI：本轮只读，不向远端写入任何状态。远端是否仍需重跑不属本次判定范围。
- 未在本地跑 `npm run ci`（全量门禁留给发版提交；本轮按共享规程只跑 typecheck / lint / 相关 spec / verify:lib，见 `gate.md`）。
