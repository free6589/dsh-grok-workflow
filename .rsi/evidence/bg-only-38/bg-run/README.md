# grok_workflow 只后台跑（bg-run）— 验证记

- 分支：`fix/bg-only-38`（本任务为该分支第一个 commit），基线 `main` 尖端 **`a749363`**（v0.13.67），版本仍 `0.13.67`
- 隔离验证环境：本仓库 `HEAD a749363` 的独立 worktree，只叠加本块改动（src/background.ts、src/run.ts、src/index.ts 的本块 hunks、五份 spec），**不含**同分支其他块（家规/值班表/双记竞态）的未提交改动；Node 26.8.1，本机
- **未合、未推、未打 tag、未发版；真机 soak `NOT_RUN`**（未 fork profile、未碰 live `~/.dsh`、未重启 3080）

## 1. 改动文件

| 文件 | 改动 |
| --- | --- |
| `src/background.ts` | 新增。后台运行注册表：铸运行号（`wfg-<n>`）、持结果、有界等待、`shutdown()` 卸载关账；完成记录保留 20 条（活跃的永不淘汰） |
| `src/index.ts` | 工具 `execute()` 改为同步容量检查（`assertRunCapacity`）+ `state.background.admit(...)` 立刻返回运行号；`runWorkflow` 不再接收 `exec.signal`（取消只归插件生命周期）；`failureMode: 'report'`；删除宿主 `timeoutMs` 声明；新增 `grok_workflow_status` 查询工具（运行号 / 列表 / `wait_ms` 有界等待，上限 10 分钟） |
| `src/run.ts` | 容量检查抽成 `assertRunCapacity`（工具与 `runWorkflow` 共用）；`ActiveState.background` 注册表；`disposeActiveState` 调 `state.background.shutdown()` 标记取消并清空 |
| `test/background-runs.spec.ts` | 新增 6 例：立即返回 / 不随轮取消 / 跑完可查 / 卸载取消 / 容量同步拒绝 / 无宿主 deadline |
| `test/plugin-lifecycle.spec.ts` `test/reliability.spec.ts` `test/timeout-config.spec.ts` `test/objective-limit.spec.ts` | 按后台唯一契约改写（`run_in_background` 无参数面本就不存在，旧前台式等待用例改为立即返回 + `_status` 查询） |
| `CHANGELOG.md` | [Unreleased] 双语条目 |
| `docs/knowledge{/VALIDATION,DECISIONS,STATE,HANDOFF}.md` | 验证记 / D-184 / 轮行 / 交接 |

## 2. 验收对照

| 验收项 | 证据 |
| --- | --- |
| 调用立刻返回运行号，插件自有后台继续跑，无前台/后台二选一 | `execute()` 先 `assertRunCapacity` 再 `admit`（src/index.ts）；测试 `returns a run id immediately while the engine is still working`：引擎未 settle（`engine.runs` 仍为 0）时调用已返回{ `runId: 'wfg-…', status: 'running'}`；测试 `does not cancel the run when the caller aborts its turn signal`：轮信号 abort 后 `run.cancel` 未被调用（targeted-specs.txt） |
| 后台跑完结果可查（新增查询工具），进度页照常实时看 | 新工具 `grok_workflow_status`（不带 run_id 列保留运行，可 `wait_ms`≤600000 有界等待）；测试 `makes the settled report readable through the query tool`：报告 status=completed / 任务 verified 可读；进度记录仍由未改动的 `runWorkflow`/引擎路径照常产出（src/run.ts 的 diff 不触碰记录产出段），进度页无需改动即实时 |
| 插件卸载/停用取消活跃后台运行，不留下无主工作 | `disposeActiveState`：原 `state.controller.abort()`（取消活跃运行）+ 新 `state.background.shutdown()`（活跃记录标 cancelled 并清空注册表）；测试 `cancels the live run and drops the record when the plugin unloads`：`run.cancel`+`run.dispose` 被调，旧运行号再查报 `no workflow run` |
| 回归测试三类断言 | `test/background-runs.spec.ts` 6 例（立即返回 / 跑完可查 / 卸载取消）+ 四份既有 spec 按新契约改写，targeted-specs.txt 5 文件 68 用例全绿 |
| typecheck+lint+相关 spec 全绿，产物重建一致 | 见 §3；lib/ 由本提交源码重建（11 文件：7 改 4 新），verify-lib 于提交后再验 HEAD 配对 |

## 3. 门禁（隔离 worktree，Node 26.8.1）

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 类型 | `npx tsc -p tsconfig.json --noEmit` | EXIT 0（typecheck.txt） |
| Lint | `npm run lint` | 0 errors（lint.txt） |
| 相关 spec | `npx vitest run` background-runs / plugin-lifecycle / reliability / timeout-config / objective-limit | 5 文件 / 68 用例全绿，EXIT 0（targeted-specs.txt） |
| 全量 | `npx vitest run`（worktree 全套，含 `npm run build` 先行） | **128 文件 / 2249 用例全绿**，EXIT 0（vitest-full.txt） |
| 产物 | `npm run build` + worktree 内提交后 `node scripts/verify-lib.mjs` | BUILD EXIT 0（build.txt）；verify-lib EXIT 0（verify-lib-committed.txt，提交后补记） |
