# 门禁（隔离 worktree 内实跑）

## 环境与隔离

| 项 | 值 |
| --- | --- |
| 隔离目录 | `/tmp/pr55-HMlA`（`mktemp -d /tmp/pr55-XXXX`） |
| 创建方式 | `git worktree add --detach /tmp/pr55-HMlA 300440534afc6c1f0cdfde2bd1962df32f4a2277` |
| 隔离树 HEAD | `300440534afc6c1f0cdfde2bd1962df32f4a2277`（`git -C /tmp/pr55-HMlA rev-parse HEAD`） |
| 依赖 | `ln -s /home/fish/projects_mine/dsh-grok-workflow/node_modules /tmp/pr55-HMlA/node_modules` |
| 为何不 `npm ci` | head 与基线 `package.json` 同为 blob `0d8665f7e545a055825cc8b0452fcd4cf67da582`（`git rev-parse HEAD:package.json` 对比 `git rev-parse 55ea5e1:package.json`），锁文件未变，按规程直接软链 |
| node / npm / git | v26.8.1 / 11.19.0 / 2.56.0 |
| 跑完后隔离树状态 | `git status --short` 为空，四项命令没有留下改动 |

全部命令都在 `/tmp/pr55-HMlA` 内执行，主树未跑任何 build/lint/tsc。每个命令都套了 `timeout 120`，未出现超时。

## 结果汇总

| # | 命令 | 退出码 | 输出尾部 | 日志 |
| --- | --- | --- | --- | --- |
| 1 | `npx tsc -p tsconfig.json --noEmit` | **0** | 无任何诊断输出（日志里只有 CMD/CWD/START/EXIT/END 五行） | `logs/tsc.log` |
| 2 | `npm run lint` | **0** | `Found 16 warnings and 0 errors.` / `Finished in 70ms on 228 files with 96 rules using 6 threads.` | `logs/lint.log` |
| 3 | `npx vitest run test/external.spec.ts` | **0** | `Test Files 1 passed (1)` / `Tests 19 passed (19)` / `Duration 478ms` | `logs/vitest-external.log` |
| 4 | `npm run verify:lib` | **0** | `lib/ at 3004405 is the build of src/ at 3004405 (357 files, byte-identical)` | `logs/verify-lib.log` |

## 逐条细节

### 1. typecheck

```
CMD: npx tsc -p tsconfig.json --noEmit
CWD: /tmp/pr55-HMlA
START: 2026-11-30T01:05:34+08:00
TSC_EXIT=0
END: 2026-11-30T01:05:40+08:00
```

零诊断。这条同时说明新增的 `for (const [knownId, state] of runs)` 与 `let idleId: string | undefined` 在 `tsconfig.json`（含 `noUncheckedIndexedAccess` 一类的严格项）下无需额外收窄。

### 2. lint

16 条 warning 全部落在未改动的文件里，逐条位置是 `test/replan.spec.ts`、`test/timeout-config.spec.ts`、`test/timeout.spec.ts`（2 处）、`test/unload-drain.spec.ts`、`test/waves.spec.ts`、`src/team-engine.ts`、`test/delivery.spec.ts`（3 处）、`test/null-collapse.spec.ts`、`test/soak-gaps-logic.spec.ts`、`test/iterate.spec.ts`、`test/step-count-unify.spec.ts`、`src/index.ts`、`src/redact.ts`。grep `external` 在 lint 日志里零命中，即本 PR 改的两个文件不产生任何 warning，0 error 也不是靠忽略文件换来的（`test`、`src` 都在 lint 范围内）。

### 3. 相关 spec

```
 ✓ test/external.spec.ts (19 tests) 24ms
 Test Files  1 passed (1)
      Tests  19 passed (19)
```

19 例含本 PR 新增的那一例（`keeps a live parent run when other conversations rotate through the bounded state cache`）。基线同一文件是 18 例，新增 1 例。

### 4. lib 产物一致性

`scripts/verify-lib.mjs` 会把 HEAD 的树导出到临时目录、用同一套 `node_modules` 重新构建，再与 HEAD 的 `lib/` 逐字节比对，不动工作树的 `lib/`。输出 `357 files, byte-identical`，退出码 0。本 PR 的 `lib/external.js`、`lib/external.js.map`、`lib/external.d.ts.map` 与源码同批，无陈旧产物。

## 未跑项

- `npm test`（全量）：`NOT_RUN`。本任务只审不合，且 `npm run test` 会先 `npm run build` 再跑全量；远端 CI 的 Node 22/24 已各自跑过 `npm test` 并成功（`ci-status.md`），本地再跑一遍没有新增信息。
- `npm run ci`：`NOT_RUN`，同上；其四个组成项里 typecheck/lint/verify:lib 已单跑、`npm test` 由远端覆盖。
- 隔离 DSH profile / 真机 soak：`NOT_RUN`，本 PR 只改缓存淘汰策略与一条回归用例，不涉及 UI 渲染路径；任务范围也不含 soak。

## 状态标记

- 四项命令的退出码与输出：`CONFIRMED`（本次实跑，日志在 `logs/`）。
- 「改动的两个文件不产生 lint warning」：`CONFIRMED`（`logs/lint.log` 中 grep `external` 零命中）。
- 全量 `npm test` 本地：`NOT_RUN`；远端等价覆盖：`CONFIRMED`（`ci-status.md`）。
