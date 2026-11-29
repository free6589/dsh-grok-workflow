# PR #51 CI 状态

- 查询时刻：**2026-11-30T01:44:49+08:00**（`gh pr view` / `gh pr checks` 同一轮）
- headRefOid：**`d26612e2a8573f9288df2544883f6c0a2e82b1c9`**（与 PR head 一致）
- workflow：`CI`，run **`46282937244`**（`https://github.com/free6589/dsh-grok-workflow/actions/runs/46282937244`）

| Check | conclusion | startedAt | completedAt | run / job |
|---|---|---|---|---|
| Node 22 | **SUCCESS** | 2026-11-29T16:15:08Z | 2026-11-29T16:16:45Z | run 46282937244 / job 141408995391 |
| Node 24 | **SUCCESS** | 2026-11-29T16:15:08Z | 2026-11-29T16:16:25Z | run 46282937244 / job 141408995681 |

- `gh pr checks 51` 复认：Node 22 `pass 1m37s`、Node 24 `pass 1m17s`，均指向上述 run/job。
- run 的 `head_sha` 与 PR head `d26612e2a857…` 一致（属本 head 的运行记录，非更早 head）。
- 无 `NOT_RUN` 项。

原始输出：[logs/ci.log](logs/ci.log)、元数据 [logs/pr-meta.json](logs/pr-meta.json)。
