# CI 状态 —— PR #54

- 查询时刻：2026-11-30T00:57:39+08:00（`logs/ci-query.txt` 第一行，与本文件同一次查询）
- 查询命令：`gh pr checks 54`（原始输出 `logs/pr-checks.txt`，退出码 0）；`gh pr view 54 --json headRefOid,statusCheckRollup`（原始 JSON `logs/pr-rollup-raw.json`）
- headRefOid：`ba6136cc88785d45d118825223b72f7bf45ecd33`
- 与本地对齐：本地 `git rev-parse refs/pr-review/54` = `ba6136cc88785d45d118825223b72f7bf45ecd33`，与 `gh pr view --json headRefOid`、与 `statusCheckRollup` 返回的 head 三者一致

## 结果

| check | status | conclusion | run / job |
| --- | --- | --- | --- |
| Node 22 | COMPLETED | SUCCESS | run [46285003351](https://github.com/free6589/dsh-grok-workflow/actions/runs/46285003351) / job [141415517195](https://github.com/free6589/dsh-grok-workflow/actions/runs/46285003351/job/141415517195) |
| Node 24 | COMPLETED | SUCCESS | run 46285003351 / job [141415517454](https://github.com/free6589/dsh-grok-workflow/actions/runs/46285003351/job/141415517454) |

`gh pr checks` 的表格视图（含耗时）：

```
Node 22	pass	1m22s	https://github.com/free6589/dsh-grok-workflow/actions/runs/46285003351/job/141415517195
Node 24	pass	1m31s	https://github.com/free6589/dsh-grok-workflow/actions/runs/46285003351/job/141415517454
```

## PR 元信息（同次查询）

`logs/pr-view-raw.json`：

- number 54，state OPEN，isDraft false
- mergeable `MERGEABLE`，mergeStateStatus `CLEAN`
- additions 53 / deletions 3 / changedFiles 7
- updatedAt 2026-11-29T16:36:47Z

## 判读

- 两个 Node 版本都是 `COMPLETED / SUCCESS`，不是 `NOT_RUN`，也不是「无记录」。
- rollup 的 head 与本地 fetch 到的 head、与 `gh pr diff` 产生 `pr54.diff` 时对应的 head 是同一个 commit，所以 CI 结论可以记在这个 diff 上。
- 仓库的远端 CI 跑的是全量门禁（`npm run ci`），因此本地只按规程跑 typecheck + lint + 相关 spec + verify:lib，没有重复跑全量。
