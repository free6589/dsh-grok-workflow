# dedup · 双记竞态修复（2026-11-29，`fix/bg-only-38`，commit `035651b`）

- 结论：同一个 `childId` 现在只有一行。引擎子代理抢在认领之前发出的第一个事件，不会再被外部翻译层另写一条 `外部子代理`（且 `outcome=failed`）。真正外来的子代理照常成行。
- 基线：`4588692`（bg-run 提交）；本块只新增提交 `035651b`，15 文件 `+296 −20`，未合入、未 push、未打 tag、未发版。
- 样本来源：`.rsi/evidence/panel-fixes-37/README.md` 记录的会话 `ffba6eca` 双记现象（同一批子代理被引擎与翻译层各写一行）。回归用例用该场景的 `childId` `af937915-253b-43d0-b135-38f9bafaab51`，不读线上会话。

## 1. 根因与改法

翻译层原本只靠 `isOwnedChild` 跳过引擎子代理，而认领发生在引擎进度行落地之后；子代理的第一个事件可以抢在认领之前到达，于是翻译层把它当成外来子代理，写下一行 `外部子代理`。

| 文件 | 改动 |
| --- | --- |
| `src/records.ts` | 新增按父会话计数的 spawn 窗口登记：`rememberPendingEngineSpawn` / `releasePendingEngineSpawn` / `hasPendingEngineSpawn`。 |
| `src/team-engine.ts` | `startActivation` 代理在调用前开窗、在回执里 `rememberOwnedChild` 认领 `childId`、`finally` 里关窗；新增 `specParentId` 与 `claimActivationChild` 两处防御性读取。 |
| `src/external.ts` | 未知子代理在父会话仍有 spawn 在飞行时按住行，等引擎行与认领落地；窗口只到回执/失败为止，真正外来的子代理在窗口结束后照常成行。 |
| `test/external.spec.ts` | 两条回归：抢跑的引擎子代理只出一行且没有翻译层自己的结束行；窗口内先说话的外来子代理在窗口关闭后仍成行并正常收尾。 |
| `lib/**` | 由 `npm run build` 从上述源码重建，提交内已包含。 |

## 2. 先红 → 后绿

在隔离工作树 `.tmp/wt-dedup-38`（基线 `4588692`）上，用同一条回归用例跑两态：

| 态 | 命令 | 结果 |
| --- | --- | --- |
| 红 | `npx vitest run test/external.spec.ts -t "engine child even when its first event beats every claim"`（登记 API 在、翻译层尚未 consult 窗口，即修复前行为） | `1 failed / 16 skipped`，`AssertionError: expected [ { …(2) }, { …(2) } ] to have a length of 1 but got 2`，`RED_EXIT=1`（`red-isolated.out`） |
| 绿 | 同一条用例 + 完整 `test/external.spec.ts`（修复后） | `17 passed`，`GREEN_EXIT=0`（`green-isolated.out`）；在提交 `035651b` 上复跑仍 `17 passed`（`external-committed.out`） |

更早一次尝试的红/绿原件保留在 `red.out`（16:18，`length of 1 but got 2`）与 `green-external.out`（16:32，`18 passed`）；那版用例后来改为显式驱动 spawn 窗口，以上面的隔离重跑为准。

## 3. 门禁（提交 `035651b` 上实测）

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 类型 | `npx tsc -p tsconfig.json --noEmit` | `TYPECHECK_EXIT=0`，无诊断输出（`typecheck-committed.out`） |
| Lint | `npm run lint` | `Found 15 warnings and 0 errors`，224 文件（`lint-committed.out`） |
| 相关 spec | `npx vitest run test/external.spec.ts test/team-engine.spec.ts test/contract-freeze.spec.ts test/progress-tab.spec.ts test/progress-panel.spec.ts test/session-poison-events.spec.ts test/composition.spec.ts` | `7 files / 210 passed`，`TARGETED_EXIT=0`（`targeted-specs-committed.out`） |
| 产物重建 | `npm run build`（隔离树） | `BUILD_EXIT=0`，client bundle `462334` / `470653` 字节（`build-isolated.out`） |
| 提交产物一致 | `node scripts/verify-lib.mjs`（主树，对 HEAD `035651b`） | `lib/ at 035651b is the build of src/ at 035651b (353 files, byte-identical)`，`VERIFYLIB_EXIT=0`（`verify-lib-committed.out`） |

隔离树工作树与提交 `035651b` 逐字节相同：`git -C .tmp/wt-dedup-38 diff 035651b --stat` 空输出。

实现时发现并修掉一处类型错误：`specParentId` 里把 `ActivationSpecView` 直接断言成 `Record<string, unknown>` 会触发 `TS2352`，改成先经 `unknown` 再断言；该修正已包含在本提交。

## 4. 与同分支其他块的关系

`fix/bg-only-38` 上「开关家规」「值班表」两块的工作树改动当时尚未提交，且与本块共用 `src/external.ts`、`src/records.ts`、`test/external.spec.ts`。本块先在隔离树里只挑出双记相关改动，再用 `git apply --cached` 落地到主树索引并提交，其余改动原样留作未提交；`docs/knowledge/` 与 `CHANGELOG.md` 只追加本块行。

## 5. `NOT_RUN`

- 真机 soak（未 fork profile、未碰 live `~/.dsh`、未重启 3080）。
- 全量 `npm test` / `npm run ci`：按 AGENTS.md §12，块内只跑类型、lint 与碰到的 spec；全量留给发版轮。
