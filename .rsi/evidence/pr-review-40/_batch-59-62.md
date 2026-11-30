# 审查合并批次 #59–#62 — 执行结果汇总

基线: origin/main d42a9ece994939cb8e0d616c25a8fc8dd3420be7
合并后 origin/main: 7eaeafb5（4 个 merge commit 依次落地）
日期: 2026-11-30

| PR | 标题 | 头 commit | CI (Node22/24) | 冲突 | 门禁 | 红绿 | 判定 | 合并结果 |
|----|------|-----------|----------------|------|------|------|------|----------|
| #59 | fix(update): refuse upgrades when installed state is unreadable | bce5e3f | SUCCESS/SUCCESS | 无 | PASS | 有效 | 能合 | MERGED → 77598ff4 |
| #60 | fix(run): enforce deadlines beyond Node timer limit | 9ee5e3e | SUCCESS/SUCCESS | 无 | PASS | 有效 | 能合 | MERGED → 4bdc7d00 |
| #61 | fix(resume): keep checkpoint digests stable across JSON serialization | dda849c | SUCCESS/SUCCESS | 无 | PASS | 有效 | 能合 | MERGED → b3326168 |
| #62 | fix(external): preserve child events across engine spawn races | 5e81b44 | SUCCESS/SUCCESS | 无 | PASS | 有效 | 能合 | MERGED → 7eaeafb5 |

- 隔离区: `.tmp/iso-pr-review-40/clone`（shared clone，npm ci，workspace-local HOME/cache），每 PR 用真实 merge commit（gate/pr-N）验证合并结果与 PR 内容逐字节一致。
- 主树与线上未被污染：未 force-push、未动 tag、未改主工作树；origin/main 仅因上述 4 个 merge commit 前进。
- 详细证据：各 PR 目录下 diff.patch / ci.txt / gate.md / verdict.md。
