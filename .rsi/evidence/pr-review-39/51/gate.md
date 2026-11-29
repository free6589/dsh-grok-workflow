# PR #51 门禁执行记录

全部命令在隔离 worktree `/tmp/pr51-BGAyp0`（detached @ `d26612e2a8573f9288df2544883f6c0a2e82b1c9`）内执行，主树未跑任何 build/lint/tsc。环境见 [logs/env.txt](logs/env.txt)：`PWD=/tmp/pr51-BGAyp0`、`HEAD=d26612e2a857…`、`node v26.8.1`、`npm 11.19.0`、`git 2.56.0`。

| # | 命令 | 退出码 | 输出尾部 |
|---|---|---|---|
| 1 | `npx tsc -p tsconfig.json --noEmit` | **0** | 空（无诊断） |
| 2 | `npm run lint` | **0** | `Found 16 warnings and 0 errors.` / `Finished in 91ms on 228 files with 96 rules using 6 threads.` |
| 3 | `npx vitest run test/taskboard.spec.ts` | **0** | `Test Files 1 passed (1)` / `Tests 27 passed (27)` / `Duration 1.26s (transform 163ms, setup 0ms, import 187ms, tests 949ms, environment 0ms)` |
| 4 | `npm run verify:lib` | **0** | `client bundle assembled: 479845 bytes → src/client/index.js` / `client bundle: 488449 bytes → lib/client.js` / `lib/ at d26612e is the build of src/ at d26612e (357 files, byte-identical)` |

原始输出：
- [logs/typecheck.log](logs/typecheck.log)（0 字节）
- [logs/lint.log](logs/lint.log)
- [logs/spec.log](logs/spec.log)
- [logs/verify-lib.log](logs/verify-lib.log)
- 退出码汇总：[logs/exits.txt](logs/exits.txt)（`TYPECHECK_EXIT=0 LINT_EXIT=0 SPEC_EXIT=0 VERIFY_LIB_EXIT=0`）

## 负控（本 PR spec 覆盖到基线）

- 基线 worktree：`/tmp/pr51-base-uOwiIO`（detached @ `55ea5e1`）。
- 把 PR head 的 `test/taskboard.spec.ts`（blob `f50391b9d57203fb2487aa74e27742db304cf1dc`，sha256 `556087…af4738`）覆盖进基线后运行同一命令 `npx vitest run test/taskboard.spec.ts`。
- 结果：**退出码 1，1 failed | 26 passed**，挂点 `test/taskboard.spec.ts:585`，`expected false to be true`（基线把活进程持有的老锁当成陈旧锁回收，用例期望 `io`）。
- 原始输出：[logs/negctrl.log](logs/negctrl.log)。

结论：该用例真锁住本 PR 的行为（基线必挂、PR head 必过）。见 [verdict.md](verdict.md) 理由四。

## 边界探针

- [logs/probe-pr-head.log](logs/probe-pr-head.log)：PR head 上 A 空锁 / B 垃圾 / C 活 PID / E 负 PID 全部 `io` 且锁保留；D 死 PID 回收、锁删除。
- [logs/probe-base.log](logs/probe-base.log)：基线五种全部回收、锁删除。
- [logs/probe-empty-lock-permanence.log](logs/probe-empty-lock-permanence.log)：PR head 上空锁 mtime 拨到 3600 秒前，连试 3 轮均 `io`、锁始终在（不可自愈）。
- 探针脚本：[logs/probe-script.mjs](logs/probe-script.mjs)、[logs/permanence.mjs](logs/permanence.mjs)。
