# PR #62 判定书 — 准予合并

PR: fix(external): preserve child events across engine spawn races (#62)
Head: 5e81b44e8d11472bd4a7dbdf44f7f1405f2c7214 → base: d42a9ece994939cb8e0d616c25a8fc8dd3420be7 (origin/main)
diff: +295 / -51, 10 files (src/external.ts, src/records.ts, test/external.spec.ts, lib/*)
CI: Node 22 + Node 24 both SUCCESS (run 46433457064). mergeStateStatus CLEAN.
门禁: typecheck 0 · lint 0 errors（17 条 warning，其中新增 1 条在 src/records.ts:860 的 releasePendingEngineSpawn 分派循环，纯样式、非阻塞）· 相关 spec 21/21 · 红绿对照有效（无修复则红，有修复则绿）· lib 与源码 byte-identical。
冲突检查: 与 origin/main 无冲突，合并结果与 PR 内容逐字节一致。

判定: **能合（MERGE）**。当父会话仍有 engine 子进程 spawn 在途时，把未知外部子代理的关键生命周期/图片事件缓冲（每子代理有上限，防转成无界抄本缓存），窗口关闭时精确回放；若期间该子代理被 engine 认领则丢弃回放。`records.ts` 新增 `onPendingEngineSpawnReleased` 订阅点，释放窗口时只通知、不破坏 spawn 路径。修复“外部子代理行与 engine 行并存”的竞态，并保持有界。
