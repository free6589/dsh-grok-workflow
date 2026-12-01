需改

# PR #51 判定书

**结论：需改。** 核心修复方向正确——活进程持有的老锁不再被当成陈旧锁回收（探针 C、负控双重证实），但同一处新策略在「锁内容读不出持有者」时改为永不回收且没有时间上限，空锁文件有一条可复现的产生路径，需补有界兜底与对应用例后再合。

## 理由

1. **活进程持锁不再被抢——修对了（CONFIRMED）。** 探针 C 在 PR head 上：锁内是活着的本进程 PID 时 `create` 返回 `io`、锁保留；基线 `55ea5e1` 上同一场景直接回收、锁被删。逐文件说明见 [diff-review.md](diff-review.md) §1 风险 1，原始输出见 [logs/probe-pr-head.log](logs/probe-pr-head.log) 与 [logs/probe-base.log](logs/probe-base.log)。

2. **不可解析/空/负 PID 的锁永不回收且无上限（CONFIRMED，需改）。** `clearAbandonedLock` 对 `Number(content)` 非安全整数或 `<=0` 一律 `return false`，且没有任何时间上限兜底；基线的年龄策略会回收这类锁。permanence 探针把空锁 mtime 拨到 3600 秒前，PR head 连试 3 轮均 `io`、锁始终在，基线首轮即回收。证据：[logs/probe-empty-lock-permanence.log](logs/probe-empty-lock-permanence.log)、[logs/probe-pr-head.log](logs/probe-pr-head.log) 的 A/B/E 项、[diff-review.md](diff-review.md) §1 风险 2。

3. **空锁文件有可复现的产生路径（CONFIRMED，需改）。** `withLock` 先 `open('wx')` 建空文件再写 PID，写失败（如 ENOSPC）或进程在两步之间被 SIGKILL 时，异常直接抛出，`finally` 只 `close` handle、不删刚建的文件；新代码对空内容 `return false`，该锁永久阻塞，恢复只能人工删文件。代码位置与推导见 [diff-review.md](diff-review.md) §1 风险 3。

4. **用例真锁住本 PR 行为（CONFIRMED）。** 把本 PR 的 `test/taskboard.spec.ts`（blob `f50391b9…`）覆盖到基线 `55ea5e1` 的隔离 worktree 上跑，1 failed | 26 passed（挂点 `test/taskboard.spec.ts:585`，期望 `io` 得到 `false`）；PR head 上 27/27 通过。负控成立，但只覆盖活 PID 一种边界，未覆盖理由 2/3 的空锁场景。证据：[logs/negctrl.log](logs/negctrl.log)、[gate.md](gate.md) 负控段、[logs/spec.log](logs/spec.log)。

5. **门禁与流水线不是阻碍（CONFIRMED）。** 四道门禁在 `/tmp/pr51-BGAyp0` 内退出码全 0：tsc 无诊断、lint 16 warn/0 error、taskboard spec 27/27、verify:lib 判 357 文件逐字节一致；远端 CI 在该 head 上 Node 22/24 双绿，run `46282937244` 的 `head_sha` 与 PR head 一致。证据：[gate.md](gate.md)、[ci-status.md](ci-status.md)、[logs/verify-lib.log](logs/verify-lib.log)、[logs/ci.log](logs/ci.log)。

6. **合并不冲突（CONFIRMED）。** `git merge-tree --write-tree origin/main d26612e2a857` 退出码 0，输出树 `a0b1028…`，无冲突；merge-base 即 `origin/main`。证据：[conflict-check.md](conflict-check.md)、[logs/conflict-check.log](logs/conflict-check.log)。

## 需改事项

- 为「锁内容不可解析」增加有界兜底（例如超过一个明显更长的最大年龄后回收），或修复 `withLock` 写锁失败时遗留空锁的路径（写失败时删除刚建的文件）。
- 为上述边界补一条用例（空锁/垃圾内容在超过最大年龄后可自愈），使负控能覆盖该行为。

## 范围外（仅记录，不扩大）

- PID 复用/僵尸进程未处理，属同批 #56 范围，本判定不对 #56 表态。
