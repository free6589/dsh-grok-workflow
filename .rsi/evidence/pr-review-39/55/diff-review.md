# diff 审读（10 个文件）

来源：`pr55.diff`（`gh pr diff 55`，222 行，01:02:59 +08:00 取回）与 head `30044053` 工作树 `/tmp/pr55-HMlA` 的实际文件内容。

## 1. `src/external.ts`（+25/−2，hunk 在 379–409 行）

改动集中在 `runsOf(sessionId)`：

- 命中已有会话时，`runs.delete` + `runs.set` 把该键移到 Map 迭代序尾部，即每次访问刷新 LRU。基线是直接 `return known`。
- 新建状态时不再调用 `rememberBounded`，改为先 `while (runs.size >= EXTERNAL_SESSION_LIMIT)` 从迭代序里找第一个 `state.open.length === 0` 的键删掉，找不到（全部活跃）就跳出，然后 `runs.set(sessionId, fresh)`。

正确性核对：

- 淘汰只会发生在「无 open run」的会话上，所以仍在飞的父 run 状态不会被逐出，这是本 PR 的目标行为。`open` 由 `noteProgressRecord` 维护：`run-start` push（external.ts:422–429），`run-end` splice（:431–435），两处都在同一个状态对象上，语义闭合。
- 全活跃时不强杀：`if (idleId === undefined) break`（:404）让缓存可以超过 64 条。注释（:391–395）声称「活跃会话数在别处已有上界」，这一点可核实：`src/config.ts:360` `FIXED_MAX_ACTIVE_RUNS = 2`（每会话）、`src/config.ts:362` `FIXED_MAX_ACTIVE_RUNS_TOTAL = 8`（全局）。另外旧格式记录也有翻译：`src/records.ts:634` 把 `tool-workflow/run-end` 映射到 `PROGRESS_RUN_END`，所以别的构建写下的 run 也会正常清空 `open`。
- 父 run 收尾路径可靠：`src/run.ts:1785` 在 settle 分支写 `progress?.runEnd(...)`，上方注释（:1783–1784）明说「即使本函数抛错也要关节点」，因此 open 项不会长期滞留，pin 不会退化成永久泄漏。
- 逐出后能否恢复：某个会话在「无 open run」时被逐出，下一次它再发 `run-start` 会重建状态（`runsOf` 建 fresh），归属逻辑重新可用。代价是 `seqHigh` 归零，该会话后续用 `external:<childId>` 开独立 run 时序号从 `EXTERNAL_SEQ_BASE` 重新起算（external.ts:150–158），可能与更早已写过的 seq 重复。这条行为**基线也完全一样**（FIFO 逐出同样丢 `seqHigh`），本 PR 没有加重也没有修，记为既有问题。

边界与残留风险（写进 verdict.md）：

1. 全部 64 条都活跃时缓存继续增长，且此时每次插入都要扫一遍 64 条找 idle；正常操作下活跃数受 2/8 限制，触发不到，但没有 TTL 兜底。
2. pin 判据是 `open.length === 0`，而 `open` 自身被 `EXTERNAL_OPEN_RUN_LIMIT = 8` 截断（external.ts:81、:427 `shift()`）。若一个会话同时开超过 8 个 run，最老的 run id 会被挤掉，极端情况下该会话看起来「空闲」而被逐出。引擎上限是每会话 2 个，正常操作达不到。
3. 每条记录都做一次 `delete`+`set`，开销是常数；淘汰扫描最坏 64 次比较，可忽略。

## 2. `test/external.spec.ts`（+25）

新增用例 `keeps a live parent run when other conversations rotate through the bounded state cache`（head 文件 255–278 行附近，diff 196–218 行）：

1. `parent-1` 先开 `run-live-cache`，此时缓存里有 1 条活跃项；
2. 循环 `EXTERNAL_SESSION_LIMIT`（64，导入自源码，不是硬编码 64）个无关会话，每个 `run-start` 后立刻 `run-end`；
3. 第 64 次插入前缓存正好到 64 条并触发淘汰，新的淘汰逻辑挑到的是空闲的 `other-parent-0`，不是活跃的 `parent-1`；
4. 断言外来子代理 `child-after-session-cache-eviction` 的 `agent-start.runId === 'run-live-cache'`，且父会话只有 1 条 `run-start`。

压力量刚好卡在容量边界上（64 条、第 64 次插入触发一次淘汰），改回基线逻辑必然淘汰 `parent-1`。负控实测证实了这一点：基线 worktree 上该用例失败，其余 18 例通过（`logs/negative-control.log`，断言 `expected 'external:child-after-session-cache-ev…' to be 'run-live-cache'`）。所以这个用例确实锁住了「缓存压力下仍在飞的父 run 状态不被清掉」，不是只验证了无关路径。

## 3. `lib/` 三个产物

- `lib/external.js`（+24/−2）：与 `src/external.ts` 的改动一一对应（删掉 `rememberBounded` 调用，换成 refresh + 只淘汰 idle 的 while 循环），无夹带。
- `lib/external.js.map`、`lib/external.d.ts.map`：单行 JSON sourcemap 整体重写，属重新构建的正常结果。
- `lib/external.d.ts` **没有**出现在 diff 里，符合预期：公开签名未变，`EXTERNAL_SESSION_LIMIT` 在基线就是 `export`（`src/external.ts:78`），测试导入它不需要新导出。
- 产物与源码是否同批一致：`npm run verify:lib` 在隔离树内 exit 0，输出 `lib/ at 3004405 is the build of src/ at 3004405 (357 files, byte-identical)`（`logs/verify-lib.log`）。这条直接回答了「lib 产物是否同批更新」——是，且是逐字节一致。

## 4. 夹带的文档与记忆文件

| 文件 | 改动 | 审读结论 |
| --- | --- | --- |
| `docs/knowledge/STATE.md` | 首行前置新条目，保留旧条目 | 内容与 `VALIDATION.md`、证据 README 口径一致（同一个 CI run 号、同一条断言、同样标 `NOT_RUN` 的本地/soak） |
| `docs/knowledge/HANDOFF.md` | 顶部插入新交接条目，旧条目正文保留 | 同上；「下一步」写的是由 lead review，符合未合并事实 |
| `docs/knowledge/VALIDATION.md` | 末尾追加 5 行状态表 | 表里 `先红/后绿/产物/本地与真机/状态` 五行与实测可对照，见下 |
| `.rsi/ROUND.md` | 追加 Round 42 段 | 与 STATE/HANDOFF 叙事一致；`status: OK（等待 review）` 与未合并事实一致 |
| `.rsi/evidence/live-parent-run-cache-2026-11-30/README.md` | 新建 37 行 | 复现步骤、修复说明、`NOT_RUN` 清单都写清楚了，未夸大 |

这些文档里的可核实断言，我独立查了三条，全部成立：

- 「旧代码上红色」：`gh run view 46284744743` → conclusion `failure`，head `d16a16d`（正是测试提交），Node 22 与 Node 24 两个 job 都 failure。
- 「修复后绿色」：`gh run view 46284999113` → conclusion `success`，head `1a2321f`（正是 README 自称的 code verification head），两个 job 都 success。
- 「后续提交只补证据与交接、不动实现和 lib」：`git diff --stat 1a2321f 30044053` 只有 5 个文件、41 插入 2 删除，全是 `.rsi/` 与 `docs/knowledge/`，无 `src/`、无 `lib/`。
- 「产物与源码一致」：由我本地 `verify:lib` 独立复现（见第 3 节）。

两处需要指出的毛病，都不构成阻塞：

1. 四个记忆文件的新条目是**单行夹字面 `\n`**（文件里是真的反斜杠加 n，不是换行）。实测计数：head 上 `HANDOFF.md` 4、`STATE.md` 4、`VALIDATION.md` 9、`.rsi/ROUND.md` 7；基线 `55ea5e1` 上分别是 3、3、8、6。也就是说这种写法在仓库里**本来就存在**，本 PR 每个文件只多加了一处，沿用的是既有坏习惯，不是本 PR 新引入。渲染上这些段落不会断行，可读性差；要修应当单独开一个清理提交，不该夹在行为修复里扩大 diff。
2. `VALIDATION.md` 与证据 README 里写「本地 `NOT_RUN`：当前工具环境无法访问 GitHub 克隆仓库」。这句在写的时候是诚实的，但已被本次审查补上：同一批命令在隔离 worktree 里跑通（`gate.md`）。记忆文件里的 `NOT_RUN` 因此偏保守，方向无害。

是否可接受随代码同 PR 合入：可以。`AGENTS.md` §6 要求「有意义的阶段完成 → 更新 STATE；交接 → 更新 HANDOFF；验证记录 → VALIDATION」，§12 要求「一个块一个证据目录、一次记忆提交」。也就是说本仓的约定就是代码与记忆/证据同批提交，不是夹带。10 个文件里 5 个是文档，确实拉长了审读面，但内容都是这次修复自身的事实，没有无关改动、没有版本号/依赖/发布相关变更，也没有 `.github/workflows` 残留（PR 文件清单里已无临时的 lib 重建工作流）。

## 5. 与 #52 的对照（只作说明，不产出 #52 判定）

`gh pr view 52` → `fix(progress): preserve active foreign-child rows at capacity`，head `ccabe66`，同 5 个文件（`src/external.ts`、`test/external.spec.ts`、3 个 `lib/external.*`）。

- 语义上不重叠、不抵触：本 PR 管的是 `runs` 这个「会话 → run 状态」缓存，淘汰只挑 idle；#52 管的是 `children` 这个「子代理 → 行」缓存，引入 `childCanBeRetired` / `reserveChildSlot`，淘汰只挑已 settle/closed 的行。两个不同的 map，同一套「活的东西不能被容量挤掉」的思路，互补。
- 文本上会撞：`git merge-tree --write-tree 30044053 ccabe66` 退出码 1，冲突只在 `lib/external.d.ts.map` 与 `lib/external.js.map` 两个单行 sourcemap；`src/external.ts` 与 `test/external.spec.ts` 自动合并成功。结论：两个 PR 谁后合谁重跑一次 `npm run build` 重生成 lib 即可，源码不需要人工解冲突。（`logs/pr52-55-mergetree.txt`）
