# PR #53 CI 状态

## 查询元数据

| 项 | 值 |
| --- | --- |
| 查询时刻（`gh pr checks 53`） | 2026-11-30T01:43:00+08:00（追加在 `logs/gh-pr-checks.txt` 末行） |
| 查询时刻（`gh pr view 53 --json statusCheckRollup`） | 2026-11-30T01:45:57+08:00（`logs/gh-query-times.txt`） |
| 查询时刻（`gh api .../actions/runs/46284311234`） | 2026-11-30T01:43:25+08:00 |
| 查询账号 | `free6589` |
| PR `headRefOid` | `bd852a6465bca84130f8bf56233ff4c686547bad` |
| 本地 PR ref | `refs/pr/53` = `bd852a6465bca84130f8bf56233ff4c686547bad` |

## 结论（`gh pr checks 53`，退出 0）

```
Node 22	pass	1m26s	https://github.com/free6589/dsh-grok-workflow/actions/runs/46284311234/job/141413350808
Node 24	pass	1m18s	https://github.com/free6589/dsh-grok-workflow/actions/runs/46284311234/job/141413351055
```

| Check | 状态 | 结论 | 耗时 | run / job |
| --- | --- | --- | --- | --- |
| Node 22 | completed | success | 1m26s | run `46284311234` / job `141413350808` |
| Node 24 | completed | success | 1m18s | run `46284311234` / job `141413351055` |

`statusCheckRollup` 两条 `CheckRun` 的起止时间（`logs/gh-pr-view.json`）：
Node 22 `2026-11-29T16:29:44Z` → `2026-11-29T16:31:10Z`；Node 24
`2026-11-29T16:29:43Z` → `2026-11-29T16:31:01Z`。

## run 元数据（`gh api repos/free6589/dsh-grok-workflow/actions/runs/46284311234`，退出 0）

```json
{"id":46284311234,"name":"CI","run_attempt":1,"status":"completed","conclusion":"success",
 "event":"pull_request","head_branch":"fix/bound-global-block-previews",
 "head_sha":"bd852a6465bca84130f8bf56233ff4c686547bad",
 "created_at":"2026-11-29T16:29:41Z","updated_at":"2026-11-29T16:31:10Z",
 "html_url":"https://github.com/free6589/dsh-grok-workflow/actions/runs/46284311234"}
```

job 层（`gh api .../actions/runs/46284311234/jobs`，退出 0，`logs/ci-run-jobs.json`）：

| job id | 名称 | status | conclusion | started | completed |
| --- | --- | --- | --- | --- | --- |
| `141413350808` | Node 22 | completed | success | 2026-11-29T16:29:44Z | 2026-11-29T16:31:10Z |
| `141413351055` | Node 24 | completed | success | 2026-11-29T16:29:43Z | 2026-11-29T16:31:01Z |

## `headRefOid` 一致性

run `46284311234` 的 `head_sha` = `bd852a6465bca84130f8bf56233ff4c686547bad`，
与 `gh pr view 53` 返回的 `headRefOid` **逐字符相同**，也与本地 `refs/pr/53` 相同。
即 CI 覆盖的就是本次审查的 head，不存在「CI 跑在旧提交上」的错配。

## 未跑的检查

无。Node 22 / Node 24 两条 check 均有记录且为 success，无 `NOT_RUN`。

## 原始文件

- `logs/gh-pr-checks.txt` — `gh pr checks 53` 原文（末行带查询时刻与退出码）
- `logs/gh-pr-view.json` — `gh pr view 53 --json ...` 原文（纯 JSON）
- `logs/ci-run-meta.json` — run `46284311234` 的元数据
- `logs/ci-run-jobs.json` — run 的 job 列表
- `logs/gh-query-times.txt` — 本轮各条查询的时刻与退出码
