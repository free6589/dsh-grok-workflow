# PR #60 判定书 — 准予合并

PR: fix(run): enforce deadlines beyond Node timer limit (#60)
Head: 9ee5e3ed2284aae1d985bdd9486f0ecebfa8c2c4 → base: d42a9ece994939cb8e0d616c25a8fc8dd3420be7 (origin/main)
diff: +170 / -38, 10 files (src/run.ts, src/config.ts, test/run-deadline.spec.ts [new], test/timeout-config.spec.ts, lib/*)
CI: Node 22 + Node 24 both SUCCESS (run 46432102665). mergeStateStatus CLEAN.
门禁: typecheck 0 · lint 0 errors · 相关 spec 15/15 · 红绿对照有效（无修复则红，有修复则绿）· lib 与源码 byte-identical。
冲突检查: 与 origin/main 无冲突，合并结果与 PR 内容逐字节一致。

判定: **能合（MERGE）**。`armRunDeadline` 把超过 Node 定时器上限（2^31-1）的 deadline 切成合法切片，不再被 Node 钳制成立即触发、也不悄悄变成无限；0 = 无限仍不装定时器。契约注释与测试同步更新，行为前后一致。
