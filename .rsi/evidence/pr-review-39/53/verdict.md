结论：合

# PR #53 判定书

- 仓库：`free6589/dsh-grok-workflow`
- PR：<https://github.com/free6589/dsh-grok-workflow/pull/53> — `fix(block-intake): bound retained previews across sessions`
- 状态：OPEN，非草稿；`mergeable: MERGEABLE`，`mergeStateStatus: CLEAN`
- head：`bd852a6465bca84130f8bf56233ff4c686547bad`（分支 `fix/bound-global-block-previews`，4 个提交）
- base：`55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e`（= `origin/main` = `merge-base`）
- 规模：10 文件，+59 / −4
- 判定时间：2026-11-30T01:39–01:46 +08:00；本判定由本轮重跑的原始输出支撑，旧一轮日志已归档在
  `logs/attempt-1/` 与 `logs/prev-round/`

## 1. 判定依据（逐条回指本目录文件）

| 检查项 | 结果 | 回指 |
| --- | --- | --- |
| diff 审查 | 通过。新增进程级上限 256，超出后淘汰全局最旧；「过期条目仍在、可报 `preview-expired`」的既有语义保持 | `diff-review.md` §2–§3，`pr53.diff`，`logs/diff-stat.txt` |
| CI | Node 22 success 1m26s、Node 24 success 1m18s；run `46284311234` 的 `head_sha` 与 PR head 逐字符一致 | `ci-status.md`，`logs/gh-pr-checks.txt`，`logs/gh-pr-view.json`，`logs/ci-run-meta.json`，`logs/ci-run-jobs.json` |
| 隔离区门禁 | typecheck 退出 0；lint 退出 0（16 warnings / 0 errors）；`test/block-preview.spec.ts` 96 passed；`verify:lib` 357 文件逐字节一致 | `gate.md` §1–§4，`logs/typecheck.log`、`logs/lint.log`、`logs/spec-pr-head.log`、`logs/verify-lib.log` |
| 负控 | base `55ea5e1` 覆盖 PR spec 后跑同一 spec：1 failed / 95 passed，退出 1；红因是「新常量缺失」而非「内存未受限」 | `gate.md` §5，`logs/spec-negctrl-base.log` |
| `lib/` 一致性 | `lib/ at bd852a6 is the build of src/ at bd852a6 (357 files, byte-identical)` | `diff-review.md` §4，`logs/verify-lib.log` |
| 与主线冲突 | 无冲突。`origin/main` 就是 `merge-base`，PR 领先 4、落后 0，`merge-tree --write-tree` 退出 0、只输出 tree `e1c1a51…` | `conflict-check.md` §1–§3，`logs/merge-tree.out`，`logs/conflict-header.txt` |
| 主树未被改动 | 审查全程在 `/tmp` 隔离 worktree 执行；产品代码与依赖清单相对 `origin/main` 零改动；未 merge / push / commit / 建分支 | `conflict-check.md` §4–§5，`logs/main-tree-state.txt` |
| 隔离区已清理 | 两个自建 worktree 已移除，`/tmp/pr53*` 无残留，`worktree list` 无 PR53 项 | `conflict-check.md` §5，`logs/cleanup.txt` |

## 2. 为什么可以合（三条硬理由）

1. **上限是真的成立，不是看起来成立。** `previews.set()` 之后同一次调用里就执行全局淘汰，
   插入后 `previews.size ≤ 256` 恒成立；`src/` 里只有一处 `previews.set`，不存在「删了再塞回去」
   打乱 Map 插入序的情况，因此「最旧」就是「最早创建」，不会误伤刚建的那条。逐处代码与行号
   见 `diff-review.md` §2，原始 diff 见 `pr53.diff`。
2. **淘汰不会放大审批面。** `startBlock` 把存在性检查（`not-found`）放在逐字引用校验
   （`approval-required`）之前，还同时比对会话归属：预览不存在或不属于本会话就直接拒绝，走不到
   引用比对，旧「确认」无法冒充新点头。失败朝安全一侧倒。审查过程见 `diff-review.md` §3.2–§3.3。
3. **门禁、负控、CI 三方一致，且 CI 覆盖的就是这个 head。** 本轮在隔离 worktree 内重跑
   typecheck / lint / spec / `verify:lib` 全部退出 0（`gate.md` §1–§4 与 `logs/` 下四份日志）；
   负控在 base 上 1 failed / 95 passed、退出 1（`gate.md` §5 与 `logs/spec-negctrl-base.log`）；
   run `46284311234` 的 `head_sha` 与 PR head 逐字符相同（`ci-status.md`），不存在「CI 跑在旧
   提交上」的错配。

## 3. 风险（已评估，不阻断）

- **老而仍有效的预览可能被挤掉。** 淘汰只看插入序，不看有效期与会话归属；只要有 256 条更晚创建
  的预览，任一更早创建、哪怕仍在 10 分钟有效期内的预览（含另一会话的）都会先被淘汰，表现是
  `not-found` 而非 `preview-expired`。触发条件苛刻（单会话上限 20），后果可恢复（重新出单），
  不产生写坏的数据、不放大审批面；代码注释已写明这一取舍。详见 `diff-review.md` §3.1。
- **淘汰优先牺牲过期条目。** 最旧的那条必然最早过期，容量压力下先掉的是已经没用的预览，方向
  是对的。

## 4. 建议（合流后补，不必卡这一单）

1. **文档补一句。** 架构文档现在写「在内存里留 `previewTtlMs`（十分钟）」，读起来像承诺十分钟
   一定还在；实际已是「最多十分钟，且总量在 256 以内」。补半句即可，错误码表本身仍准确。
   位置见 `diff-review.md` §5.1。
2. **补一个跨会话组合测试。** 现有新用例只覆盖「一会话一条、插到 257 条」；另一条只插 21 条，
   压不到全局上限。「会话 A 有一条有效预览 + 其余会话灌满 256 条」这个组合没有用例，所以
   「跨会话全局预览上限」这一行为没有被任何会在 base 上以内存增长形态变红的用例锁住。要补的
   测试得先想清楚期望：A 那条是「存活」还是「被淘汰并报 `not-found`」——当前实现是后者。详见
   `gate.md` §5、`diff-review.md` §5.2。
3. **给两个上限加个关系约束。** 没有东西保证总数上限 ≥ 每会话上限；将来谁把总数调到 20 以下，
   「每会话 20 条」的承诺会静默失效且没有测试会红（`diff-review.md` §5.3）。
4. **负控红因可读性。** 新用例标题插值新常量，base 上该常量不存在，标题显示「超过 undefined」，
   循环一次都不执行——负控因此以「常量缺失」而非「内存未受限」的形态变红。红绿成立，但红因
   容易误读，测试里对常量做个显式存在断言会更清楚（`gate.md` §5）。

## 5. 证据清单（均在本目录 `ls` 可见）

| 文件 | 内容 |
| --- | --- |
| `README.md` | 八项证据索引与本轮重跑摘要 |
| `diff-review.md` | 改动文件清单、逐处意图、语义与安全审查、`lib/` 一致性 |
| `ci-status.md` | 查询时刻、run/job、`headRefOid` 一致性、Node 22/24 结论 |
| `gate.md` | 四条门禁的命令、退出码、输出尾部、负控结果 |
| `conflict-check.md` | `merge-base`、`merge-tree` 退出码与输出、主树状态、清理确认 |
| `verdict.md` | 本判定书 |
| `pr53.diff` | `gh pr diff 53` 原文 |
| `logs/` | 本轮重跑原始输出；`logs/attempt-1/`、`logs/prev-round/` 为历史归档 |

审查者未提交评论、未 merge、未 push、未改动任何产品代码。
