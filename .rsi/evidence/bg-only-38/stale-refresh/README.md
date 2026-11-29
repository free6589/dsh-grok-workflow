# §11 重跑变蓝 + 实时刷新（stale-refresh）

2026-11-29 用户截图报的两个显示 bug（迭代RSI 会话，截图存档见
`.rsi/evidence/pending-requirements-2026-11-29.md` §11）：失败的卡重跑后黄到底，进度页
状态变化（开工/完成/没过/重跑）不手动刷新不上屏。本块一次修第一个、钉住第二个的订阅
路径，全部用用户自己的真实事件流做回归。

## 1. 结论先行

- 重跑开工那一刻卡片变蓝（`doing`），不再黄到重跑结束；失败痕迹留在它自己的行上，
  不再染卡。改动是折取层的一处语义：失败的行只要有**更晚的同单位尝试**（同一
  phase＋同一角色词）存在即不再算"当前失败"——更晚尝试完成时替换它（2026-11-22 的
  旧规则保留），更晚尝试还在飞时同样让位（§11 新规则）。运行已停而重跑行未落定仍读
  `blocked`；两边都失败且没有在飞的行仍读 `failed`，口径不扩大。
- 实时订阅路径用真实事件序列逐事件钉死：插件的增量化路径（event match → start/
  update → buildViewNode → Builder.apply，与宿主 assembler 的驱动方式一致）在真实
  流的**每一个前缀**上都与全量重放逐字节一致，且每个事件都重新发布快照；重复投递的
  结算事件保持快照引用不变（缓存订阅不空转重绘）。

## 2. fixture：真实事件序列

`test/fixtures/bg-only-38-stale-refresh-events.json` = 用户看板的那个运行
`49a2a6a9-9efb-4b46-adb2-31428a3a67a9`（session-240b9c10，seq 5414–5459，31 条记录）
原样导出（仅补 `ignorable:true` 信封字段，data 字段未动）。它覆盖完整的 §11 场景：

| 记录 seq | 事件 | 任务2 卡（新口径） |
|---|---|---|
| 5422 | 第 1 次执行 agent-end failed | `failed`（没过，当前失败） |
| 5424 | 同单位重跑 agent-start（跑 47 分钟） | **`doing`（重跑开工即蓝）** |
| 5439 | 重跑 agent-end completed | `done` |
| 5449 | 执行（尝试 2）agent-end failed | `failed`（没过，无在飞行） |
| 5451 | 再次重跑 agent-start | **`doing`** |
| 5452 | 再次重跑 agent-end failed | `failed`（两次都黄不了也不会假蓝） |
| 5459 | run-end error | `failed`（收口读失败） |

红绿对照（同一 fixture，同一读法）：
- `red-old-fold.json` —— 修复前（HEAD `8764c6e` 的 lib/client.js，即用户看到的版本）：
  5424/5451 重跑在飞时 `nodeState: "failed"`、recovered 空，正是"黄到底"。
- `green-new-fold.json` —— 修复后：5424/5451 读 `doing`，收口 `failed`。

fixture 取证命令（会话存档只读解压，未写会话）：
`zstd -d -c ~/.dsh/sessions/--home-fish-projects_mine-dsh-grok-workflow--/session-240b9c10-a1ce-4921-a085-4f62032c4251/session.v4.jsonl.zstd`
后过滤 `plugin:grok-workflow/progress/*`。

## 3. 改了什么

- `src/progress-tab.ts` `recoveredFailureSeqs`：更晚同单位尝试 `completed` **或
  未落定（在飞）** 都算替换；`recoveredFailureSeqs`/`nodeState` 头注释同步改写。
  `currentFailureCount`（红色计数）随之归零于重跑在飞期间。服务端 `_status`/track
  与页面同口径。
- `src/client/progress-tab.js` `progressRecoveredFailures`：同一语义的客户端镜像；
  `src/client/index.js` 由九个 fragment 重新拼装（构建校验字节一致）。
- `test/stale-refresh.spec.ts`（新，7 例）：§11 的卡色回归（真实 fixture 的四个时刻
  ＋跨单位不误伤＋收端口径）＋订阅路径回归（31 事件逐事件 live==全量重放、逐事件重
  发布、开工/完成/没过/重跑四时刻卡色、重复结算不重绘）。
- `test/progress-tab.spec.ts`：旧钉子"重跑没落定保持红"按 §11 翻转为"重跑开工即
  doing"，失败行标记仍在卡成员上；两边都失败仍红、计数 2 不变。
- `test/client.spec.ts`：同一旧口径的三处跟随——重跑在飞卡 `doing`；在飞期间不再出
  "卡在…"句（stuck 行只读未被接手的失败，重跑在飞时说"卡住"正是截图里的假话）；
  运行已停且重跑行未落定读 `blocked`（原 blocked 规则自然接管）。flow/chip/步数句
  断言全部原样通过，口径未扩大。
- `lib/*`：`npm run build` 重建。

## 4. 门禁（本机 Node 26.8.1，2026-11-29）

| 门禁 | 命令 | 结果 |
|---|---|---|
| typecheck | `npm run typecheck` | 0 诊断，`TSC_EXIT=0`（typecheck.out） |
| lint | `npm run lint` | **0 errors** / 16 warnings（全部在先提交的旧 spec，本块文件 0），`LINT_EXIT=0`（lint.out） |
| 定向 | `vitest run test/stale-refresh.spec.ts` | 7/7 绿 |
| 全量 | `npm test`（含 build） | **131 files / 2281 tests 全绿，TEST_EXIT=0**（full-test.out） |
| lib 校验 | `npm run verify:lib` | HEAD 提交态 357 文件字节一致（本块提交后需复跑一次确认提交态，见提交后复跑记录） |

红绿记录：修复前基线（HEAD lib/client.js）`red-old-fold.json`；开发中途新 spec 对旧
树 5 红 2 绿（红：重跑在飞期待 doing 得 failed、在飞恢复期待 Set{2} 得 Set{}——与
red-old-fold 一致）。

## 5. 实时刷新的边界（诚实记录）

- 插件侧订阅路径已由测试钉死（见 §1）；宿主侧（dsh-client-ui-conversation 的
  assembler → snapshot store → React useSyncExternalStore）源码走读为正确的发布链
  （dirty → apply → publish → notify），未发现插件可修的缺口。
- 真机 soak `NOT_RUN`：本块未 fork profile 验证运行中实例的上屏表现；且 live 实例
  装的是旧版本插件，页面里连本修复前的多项改动都还没有——截图里的"手动刷新才变"
  在插件侧可归因的路径已排除（增量化路径与全量重放在真实流上无分歧），剩余变量在
  宿主传输/运行态与 live 版本，属发版＋live 升级后由 lead 收口验证。
- 相邻缺陷（本块不修，留给归属块）：`eventDefinition.update` 的重放重建不带
  `agent-image`，成员行的图片列表会在下一个事件的重折中丢失（live 与全量重放在带图
  行上会分叉）；本块 fixture 无图片事件，prefix 等价测试不受影响。

## 6. 红线

未碰 live、未重启服务、未 force-push、未动 tag、未 publish、未写密钥；只提交
`fix/bg-only-38`；scratch 全部在 `.tmp/`（gitignored）并已清理；上一轮探针残留
`test/tmp-probe-rerun.spec.ts`、`.tmp-pt.diff` 已随本块清除（内容已并入正式
fixture/spec）。
