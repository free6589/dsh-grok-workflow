# CI 与 PR 状态（API 实测）

## 1. 实测值

| 字段 | 值 | 查询时刻 |
| --- | --- | --- |
| `isDraft` | **false** | 2026-11-30T01:02:19+08:00、2026-11-30T01:06:35+08:00 两次查询一致 |
| `number` / `title` | 55 / `fix(progress): retain live parent run state under cache pressure` | 01:02:19 |
| `headRefOid` | `300440534afc6c1f0cdfde2bd1962df32f4a2277` | 01:02:19 |
| `headRefName` / `baseRefName` | `fix/retain-live-external-run-state` / `main` | 01:02:19 |
| `state` | `OPEN` | 01:02:19 |
| `mergeable` / `mergeStateStatus` | `MERGEABLE` / `CLEAN` | 01:02:19 |
| `additions` / `deletions` / `changedFiles` | 117 / 8 / 10 | 01:02:19 |

`git rev-parse refs/pr-review/55`（fetch 后本地 ref）= `300440534afc6c1f0cdfde2bd1962df32f4a2277`，与 API 的 `headRefOid` 完全一致，所以后面所有门禁跑的就是这个 head。

## 2. 当前 head 的检查结果

`gh pr checks 55`（01:06:35）：

| 检查 | 结果 | 耗时 | run / job |
| --- | --- | --- | --- |
| Node 22 | pass（rollup `SUCCESS`） | 1m12s | run `46285753906` / job `141417887005` |
| Node 24 | pass（rollup `SUCCESS`） | 1m31s | run `46285753906` / job `141417886763` |

`gh run view 46285753906` 复核：`conclusion=success`，`headSha=300440534afc6c1f0cdfde2bd1962df32f4a2277`，两个 job 均 success。head 与检查对象一致，没有「拿旧提交的绿色冒充当前 head」的情况。

原始输出：`logs/ci-rollup.json`、`logs/ci-checks.txt`、`logs/ci.log`。

## 3. 与任务书的 draft 口径不符（单独标注）

- 任务书称「#55 是 draft」。
- API 两次查询均返回 `isDraft: false`（01:02:19、01:06:35）。
- 共享规程的上下文补充说「同批里真正的 draft 是 #56」。我对 #56 也查了一次（01:08:36）：`#56 fix(taskboard): identify lock owners beyond reusable PIDs`，`isDraft: false`，head 分支 `fix/taskboard-lock-pid-identity`。**#56 同样不是 draft**，所以这句补充也未获证实。

以 API 实测为准：#55 处于正常（非 draft）评审状态。对判定的影响：任务书的 draft 描述不改变本 PR 的审查范围与结论，也不构成「草稿所以先别合」的理由；反过来，也不能因为任务书写了 draft 就把它当成未完成品降低审查标准。本审查按普通 PR 全量执行，结论见 `verdict.md`。

## 4. PR 自带的红→绿记录，独立复核

| 声称 | 独立查询 | 结果 |
| --- | --- | --- |
| 旧实现上新增用例变红：Actions `46284744743` | `gh run view 46284744743` | `conclusion=failure`，head `d16a16d`，Node 22 job `141414709262` failure、Node 24 job `141414709240` failure — **成立** |
| 修复并重建 lib 后变绿：Actions `46284999113` | `gh run view 46284999113` | `conclusion=success`，head `1a2321f`，Node 22 job `141415504605`、Node 24 job `141415504274` 均 success — **成立** |
| 之后只有文档提交：`1a2321f` 即代码验证 head | `git diff --stat 1a2321f 30044053` | 5 文件 41+/2−，全是 `.rsi/` 与 `docs/knowledge/`，无 `src/` 无 `lib/` — **成立** |

`isDraft` 之外没有需要声明为 `NOT_RUN` 的 CI 项：两个检查都有结论，run/job 标识齐全。

## 5. 状态标记

- `isDraft=false`：`CONFIRMED`（API 两次，带查询时刻）。
- Node 22/24 在当前 head 上 SUCCESS：`CONFIRMED`（`gh pr checks` + `gh run view`）。
- 历史红/绿 run 与文档叙述一致：`CONFIRMED`（`gh run view`）。
- #56 是否 draft：实测 `false`，`CONFIRMED`；「#56 是真正的 draft」这一说法：`CONFIRMED 为假`。
