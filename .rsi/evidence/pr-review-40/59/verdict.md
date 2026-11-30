# PR #59 判定书 — 准予合并

PR: fix(update): refuse upgrades when installed state is unreadable (#59)
Head: bce5e3ff2338a2b9b232241df84f909ebdacddd5 → base: d42a9ece994939cb8e0d616c25a8fc8dd3420be7 (origin/main)
diff: +37 / -2, 5 files (src/update-surface.ts, test/update-surface.spec.ts, lib/update-surface.{js,js.map,d.ts.map})
CI: Node 22 + Node 24 both SUCCESS (run 46430809862). mergeStateStatus CLEAN.
门禁: typecheck 0 · lint 0 errors · 相关 spec 29/29 · 红绿对照有效（无修复则红，有修复则绿）· lib 与源码 byte-identical。
冲突检查: 与 origin/main 无冲突，合并结果与 PR 内容逐字节一致。

判定: **能合（MERGE）**。改动小且聚焦：未读到的已装状态改为 fail-closed（抛 update/current），拒绝在配置无法读取时盲目覆盖/降级，守护“绝不盲目替换已装插件”的约定。测试证明该守卫真实生效。
