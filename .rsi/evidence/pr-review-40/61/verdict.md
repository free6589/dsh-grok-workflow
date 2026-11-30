# PR #61 判定书 — 准予合并

PR: fix(resume): keep checkpoint digests stable across JSON serialization (#61)
Head: dda849cf31df93040f54ba655918349b48575a03 → base: d42a9ece994939cb8e0d616c25a8fc8dd3420be7 (origin/main)
diff: +33 / -6, 5 files (src/resume/validator.ts, test/resume-validator.spec.ts, lib/resume/validator.{js,js.map,d.ts.map})
CI: Node 22 + Node 24 both SUCCESS (run 46431214398). mergeStateStatus CLEAN.
门禁: typecheck 0 · lint 0 errors · 相关 spec 21/21 · 红绿对照有效（无修复则红，有修复则绿）· lib 与源码 byte-identical。
冲突检查: 与 origin/main 无冲突，合并结果与 PR 内容逐字节一致。

判定: **能合（MERGE）**。`canonicalJson` 现在按 JSON 序列化语义丢弃值为 `undefined` 的对象属性，使 seal → JSON.stringify → validate 对未变的 checkpoint 不再误报 digest 漂移。改动极小、语义一致，测试覆盖 round-trip 场景。
