合

# PR #55 判定书

对象：`fix(progress): retain live parent run state under cache pressure`，head `300440534afc6c1f0cdfde2bd1962df32f4a2277`，base `main` @ `55ea5e1`。审查时刻 2026-11-30 01:02–01:09 +08:00。

## 理由（逐条回指同目录文件）

1. **改动正确且最小，目标行为成立。** `src/external.ts` 只在 `runsOf` 里做两件事：命中已有会话时把它移到 Map 迭代序尾部（刷新 LRU），新建状态时只淘汰 `state.open.length === 0` 的会话，全部活跃就不淘汰。`open` 由同一文件的 `run-start`/`run-end` 两支维护，语义闭合；父 run 收尾在 `src/run.ts:1785` 的 settle 分支无条件下写，所以 pin 不会退化成永久泄漏。逐行审读见 [diff-review.md](diff-review.md) §1。

2. **新增用例确实锁住了新行为，不是空转通过。** 把本 PR 的 `test/external.spec.ts` 覆盖到基线 `55ea5e1` 的独立 worktree 上跑同一命令，结果 **1 failed | 18 passed**，失败断言正是 `expected 'external:child-after-session-cache-ev…' to be 'run-live-cache'`；在 head 上同一文件 19 例全绿。也就是说基线不通过、修复后通过，用例锁的正是「缓存压力下仍在飞的父 run 状态不被清掉」。原始输出 [logs/negative-control.log](logs/negative-control.log)、[logs/vitest-external.log](logs/vitest-external.log)，说明见 [diff-review.md](diff-review.md) §2。

3. **四项门禁在隔离树内全绿。** `/tmp/pr55-HMlA`（detach 到 head，软链主树 node_modules，`package.json` 与基线同 blob 故不重装）内：`npx tsc -p tsconfig.json --noEmit` exit 0 零诊断；`npm run lint` exit 0（16 warning / 0 error，且改动的两个文件零 warning）；`npx vitest run test/external.spec.ts` exit 0（19/19）；`npm run verify:lib` exit 0（357 文件逐字节一致）。命令、退出码、输出尾部见 [gate.md](gate.md)，原始日志在 [logs/](logs/)。

4. **CI 在当前 head 上通过，且与 head 对得上。** `headRefOid=30044053…` 与本地 fetch 的 `refs/pr-review/55` 一致；`gh pr checks 55` 显示 Node 22（run `46285753906` / job `141417887005`）与 Node 24（同 run / job `141417886763`）均 pass，`gh run view` 复核 `headSha` 为该 head、`conclusion=success`。PR 自述的红→绿两个历史 run（`46284744743` failure @ `d16a16d`、`46284999113` success @ `1a2321f`）也已独立复核成立。见 [ci-status.md](ci-status.md) §2、§4。

5. **与 `origin/main` 无冲突。** merge-base = `55ea5e1`（等于 origin/main tip），`git merge-tree --write-tree origin/main 30044053…` 退出码 0、无 `CONFLICT` 行；对本地 main tip `1cc27b1` 复跑同样退出码 0。见 [conflict-check.md](conflict-check.md)。

6. **夹带的文档/证据可接受。** 10 个文件里 5 个是 `docs/knowledge/{STATE,HANDOFF,VALIDATION}.md`、`.rsi/ROUND.md`、`.rsi/evidence/live-parent-run-cache-2026-11-30/README.md`。内容全是本次修复自身的事实，与 `VALIDATION.md` 口径一致，可核实的三条（红 run、绿 run、`1a2321f..30044053` 仅文档）我都独立查过；没有无关改动、依赖或版本变更、`.github/workflows` 残留。本仓 `AGENTS.md` §6/§12 本来就要求代码与记忆、证据同批提交，所以不算夹带。见 [diff-review.md](diff-review.md) §4。

## 单列：draft 状态与任务书不符

任务书写「#55 是 draft」。API 实测 `isDraft = false`，两次查询（2026-11-30T01:02:19+08:00、01:06:35+08:00）一致；`gh pr view 55 --json isDraft` 的原值已记进 [ci-status.md](ci-status.md) §1、§3。任务书另称「同批真正的 draft 是 #56」，我查了 #56（01:08:36）也是 `isDraft: false`，这句同样不成立。

对判定的影响：无。`isDraft=false` 只表示这不是草稿、可以进入合并决策，不改变审查范围，也不改变上面六条理由的成立与否；反过来，我也没有因为任务书写了 draft 就降低标准——门禁、负控、CI、冲突四项都是按普通 PR 全量跑的。这一差异属于任务书描述错误，不是 PR 的问题。

## 残留风险（不构成阻塞，供维护者知情）

1. **全活跃时缓存可超 64 且无 TTL。** `if (idleId === undefined) break` 之后仍然 `set`，所以 64 条全活跃时会继续增长，此后每次插入要多扫 64 条。正常操作触发不到：引擎上限是每会话 2 个、全局 8 个活跃 run（`src/config.ts:360`、`:362`），且 `run-end` 在 settle 分支无条件下写（`src/run.ts:1785`）。但如果某次 `append` 失败导致 run-end 缺失，该会话会一直 pin 住，长进程里会缓慢积累。建议后续加一个基于时间的兜底（例如超过 N 分钟未更新的 open 项允许淘汰），不必在本 PR 里做。
2. **pin 判据依赖 `open` 非空，而 `open` 本身有 8 条上限**（`src/external.ts:81`、`:427` 的 `shift()`）。一个会话并发超过 8 个 run 时，最老的 run id 会被挤出，理论上可能让该会话看起来空闲并被淘汰。引擎上限 2 个/会话，正常达不到。
3. **被淘汰后 `seqHigh` 归零导致序号可能重复。** 这是基线 FIFO 也有的既有行为，本 PR 未加重也未修。

## 未验证范围

- 全量 `npm test`：`NOT_RUN`（本任务只审不合；远端 Node 22/24 已各跑过并成功）。
- 隔离 DSH profile / 真机 soak：`NOT_RUN`（本 PR 不涉及 UI 路径，任务范围也不含 soak）。
- 与 #52 的合并顺序实测：只做了 `merge-tree` 冲突探测（`CONFLICT` 仅在两个 sourcemap），未真正合并验证。

## 状态标记

- 六条理由对应的代码、门禁、负控、CI、冲突事实：`CONFIRMED`（`logs/` 与各文件内命令）。
- 残留风险 1、2、3：`CONFIRMED`（源码位置已注明），影响评估为「正常操作不可达」。
- 全量测试与 soak：`NOT_RUN`。
- `isDraft=false`：`CONFIRMED`（API 实测，带时刻）。
