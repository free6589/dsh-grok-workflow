# panel-fixes-37 · 汇总不提前亮（进度页下游格子）

- 日期：2026-11-29（Asia/Singapore）· 级别：**CONFIRMED**（真实事件样本 + 先红后绿 + 本树门禁 + 产物比对）
- 需求来源：操作者真机报告——会话 `ffba6eca` 两个任务、任务 2 执行中、17 条进度事件、**没有任何汇总/收工记录**，
  页面上的「汇总」却提前亮了
- 本块只改进度页的读数与测试、文档；不改翻译层，不碰 live `~/.dsh`，不重启 3080

## 0. 一句话结论

面板把外来子代理那一行的 `seq` 当**位置**用（该号段从 `1_000_000` 起，故意压在引擎之上），4 条 `外部子代理` 行
于是永远排在所有工作行之后、被折进**汇总**盒（`calls=4`，3 条 `failed`）→ 汇总提前变红、可点开，
卡住句还误报「卡在 3：外部子代理 第 1 遍没过」（`gate/readings-before.json`、`gate/red.out`）。
修法三处：摆放改按**到达顺序**（`order`）；外来行**不上色、不站住读者位置、不报卡住**；边界用
`EXTERNAL_SEQ_BASE` 两侧钉住。修后同一样本：`sum/accept/end` 全 `pending`，汇总 `calls=[]` 且不可点开，
读者位置在任务 2，无卡住句（`gate/readings-after.json`）。

## 1. 真实样本

| 项 | 值 |
| --- | --- |
| 原样事件 | `test/fixtures/panel-fixes-37-real-events.json`（17 条；sha256 `bc70f4d4fad6d93303f730c43370575948df6840a87a866bd3c084a6d4c69c97`，与本块开工时的 `.tmp/panel-fixes-37/real-events-fixture.json` 逐字节相同） |
| 折叠 | 1 run / 8 行调用；`summaryFinalDraft` / `summaryRejected` / `stopReason` 全 `undefined` |
| 行构成 | 4 条带腿（`执行`/`检查`/`复核`/`执行`）+ 4 条 `外部子代理`（`seq` 1_000_000…1_000_003） |

## 2. 先红 → 后绿

| 步 | 命令 | 结果 |
| --- | --- | --- |
| 先红 | 旧产物 `git show HEAD:src/client/index.js` → `src/client/index.js`，再跑 `npx vitest run test/progress-panel.spec.ts -t '汇总不提前亮'` | **5 failed / 1 passed**，`RED_EXIT=1`（`gate/red.out`）；失败点：汇总 `failed`、外来行占盒、`EXTERNAL_SEQ_BASE` 边界不成立、页面树读数不符 |
| 后绿 | 同一组用例（修复后产物） | **6 passed / 58 skipped**，`GREEN_EXIT=0`（`gate/green.out`） |

修前/修后同一份样本的模型读数：`gate/readings-before.json`（汇总 `failed`、`calls=4`、`stuck.nodeId=sum`）→
`gate/readings-after.json`（汇总 `pending`、`calls=0`、`stuck=null`；`plan.calls` 0→1、`t1.calls` 3→6，
外来行回到它们真正到达的位置，只是不再着色）。

## 3. 门禁（本树实测）

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 类型 | `npx tsc -p tsconfig.json --noEmit` | `TYPECHECK_EXIT=0`（`gate/typecheck.out`） |
| Lint | `npm run lint` | 14 warnings / 0 errors，221 文件，`LINT_EXIT=0`（`gate/lint.out`） |
| 相关 spec | `npx vitest run` 15 份（client / panel / panel-model / screen-walk / notrun-shots / soak-gaps / progress-tab / connector / overlap-readings / hint-absent / panel-links / dead-key / contract-freeze / i18n-parity / external） | **15 文件 / 448 测试全绿**，`SPEC_EXIT=0`（`gate/targeted-specs.out`） |
| 全量 | `npm test`（build + vitest） | **126 文件 / 2242 测试全绿**，175.56 s，`FULL_SUITE_EXIT=0`（`gate/full-test.out`） |
| 产物 | `npm run build` + `cmp src/client/index.js lib/client.js` + `sha256sum` | 逐字节相同（480088 字节，`sha256 b980e0b0…179a6806`），`BUILD_EXIT=0` / `CMP_EXIT=0`（`gate/build.out`） |

## 4. 改了什么

| 文件 | 变化 |
| --- | --- |
| `src/client/progress-tab.js` | 新增 `PROGRESS_EXTERNAL_SEQ_BASE`（镜像 `EXTERNAL_SEQ_BASE`）、`progressRowIsForeign`、`panelRecordedPosition`；`panelRecordedOrder` 改按到达序号；`panelBoxRows` 的「前面/后面」比较改按位置；`plan` / `sum` / 任务卡状态、读者位置、卡住判定都排除外来行 |
| `src/client/index.js` / `lib/client.js` | 拼装产物重建，逐字节相同 |
| `test/fixtures/panel-fixes-37-real-events.json` | 真实样本入库（回归用例读它） |
| `test/progress-panel.spec.ts` | 新增 6 条用例：样本折叠、模型读数、页面树读数、外来行占盒不上色、外来行不抢读者位置、`EXTERNAL_SEQ_BASE` 两侧边界 |
| `docs/knowledge/DESIGN-progress-tab.md` | §28 根因与三处规则 |
| `docs/knowledge/VALIDATION.md` / `CHANGELOG.md` | 验证记 / `[Unreleased]` 一行 |

## 5. `NOT_RUN`

- 隔离 fork 真机截图：本块只做模型级与页面树级验证（页面树用宿主同一份 bundle 渲染）
- 翻译层竞态（同一子代理被引擎与翻译层各写一行）的修复：另立块
