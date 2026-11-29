# house-rule-38 — 开关=家规（fix/bg-only-38，提交 cc4bdec）

要求 §9：工作流开关打开时，插件往会话挂一份长期家规；关掉就不挂，点名才用。
三条自查决定一条消息该不该走工作流，点名禁走自带团队协作 / 共享任务板 / 裸子代理；
事前拦不住（插件无权拦宿主的工具调用），改为事后查岗：开关开着却有外来子代理绕开
工作流干活，就在进度页记一行违规。隔离真机证明：自带团队工具关掉，插件照样能派出自家工人。
本块还接完了上一轮留下的红测试：spawn 窗口接缝（引擎打窗 / 翻译层认领）转绿。

## 1. 落地（本块新增/改动，全部在提交 cc4bdec）

| 文件 | 作用 |
| --- | --- |
| `src/house-rules.ts`（新） | 家规正文（中/英）与安装点。挂在 `agent/pre-step`：会话开关（`plugin:grok-workflow/mode` 的 `enabled===true`）打开时，给每条**用户本人**消息尾部追加一个文本块；关掉原样返回同一个 decision 对象。跳过子代理会话、schedule/plugin 来源消息。规则里用具名工具（`config.toolName`）。 |
| `src/index.ts` | `installHouseRules({ ctx, logger, config, readConfig })` 在 `apply()` 里安装（随插件生命周期，卸载即拆除）；监听器计数注释 3→4。 |
| `src/records.ts` | 新增 `PROGRESS_VIOLATION`（`plugin:grok-workflow/progress/violation`）记录类型与 `ProgressViolation` 负载。 |
| `src/external.ts` | 事后查岗：外来子代理开行时，若**父会话自己的开关是开的**且**没有可加入的工作流运行**，写一条违规记录进它那条独立运行。开关关着、或子代理并入了运行（走了插件）都不记。 |
| `src/progress-tab.ts` | `PROGRESS_EVENT_TYPES` 11→12（加 `violation`，在 `agent-image` 与 `run-end` 之间），`foldProgressRuns` 折叠成 `run.violations`（按 childId 去重）。 |
| `src/team-engine.ts` | **spawn 窗口接缝修复**：安装版 `dsh-workflow-ptc` 把 `parent` 嵌在 `spec.request.parent`（扁平宿主镜像放 `spec.parent`），旧实现只读顶层，窗口永远打不上（红测试实得 `window:false`）。`withActivationParent` 先把双形状归一化（副本，不改引擎原 spec），再 `specParentId` 打窗、回执处认领；`test/team-engine.spec.ts` 的 seam 用例转为 `window:true, claimed:false`。 |
| `src/client/i18n.js`、`progress-tab.js`、`index.js` | 进度页在页头下、流程图上方画一行 `ProgressHouseRuleNotice`（`data-gw-progress-house-rule`，`role=status`，带子代理名 title）；文案「家规开着：{count} 个外部子代理绕开工作流干了活」。顺带修掉 ProgressView 的 JSDoc 被新函数插断（块移回函数前）。`index.js` 由九段 fragment 逐字节拼装（`npm run build` 校验通过）。 |
| `lib/` | `npm run build` 全量重建（含 lib/team-engine.js 恢复与 src 一致——上一轮对 lib 的手改被正确产物覆盖）；`npm run verify:lib`：lib 与 src 构建产物逐字节一致。 |

## 2. 验收对照

| 验收条 | 证据 |
| --- | --- |
| 接完家规半成品：seam 用例转绿，挂载/三条自查/禁走名单/违规查岗完整 | `targeted-specs.out`：13 份 spec 449 用例全绿（含 team-engine seam 用例）。`test/house-rules.spec.ts`（新，11 用例）：正文含三条自查（中英、顺序固定）与三个禁走名；真 Session + 真安装的预步监听器把块追加到用户消息尾、原文逐字节保留；关/无记录返回**同一个** decision 对象。`test/external.spec.ts`：开关开 + 裸外来子代理 → 写 `PROGRESS_VIOLATION`；关 / 并入运行 → 不写。`test/progress-panel.spec.ts`：进度页画出违规行（文本、title、role、位置），无违规不画。 |
| 隔离验证：不依赖自带团队开关，自家工人照常派出 | `soak.txt` + `soak-sessions.txt`：scratch home（headless 模板 profile，DSH_HOME=.tmp/house-rule-soak2，验完删）关掉 `tool-agent-team`，两次真实 workflow run（48560ad7 / 8977714d）**均 completed**，5 个子会话全部 `origin=subagent`、真实跑了 python3/检查队形；父会话工具清单无任何 team 工具；`progress/violation` 零误报（引擎子女被认领）。第一轮 run1 被外层 280s 超时掐成 cancelled（伪影，照实记）。 |
| typecheck+lint+相关 spec 全绿，单独提交 | `typecheck.out`（提交前全树 EXIT=0；提交后排除并发块未提交文件的复测 EXIT=0）、`lint.out`（0 errors，EXIT=0）、`targeted-specs.out`（EXIT=0）、`full-test.out`（130 文件 / 2274 用例全绿，EXIT=0，18:41 提交态实测）。单独提交 **cc4bdec**（43 文件，不含值班表与并发块文件）。 |

## 3. 设计取舍

- **为什么挂 `agent/pre-step` 而不是 system prompt 段**：system prompt 段在加载时注册一次，读不到“这个会话开、那个会话关”的每会话开关；`agent/pre-step` 是宿主给插件唯一能改 model-facing 文本的准入点（`src/force-team.ts` 同款）。改的只是追加一块，消息 id/role/source/其余块都不动。
- **只认会话自己的记录，不认部署默认**：家规与合成器开关同一口径，避免“按钮说关、家规却偷偷挂上”。
- **不做事前硬拦**：插件拿不到工具调用否决权（章程禁碰内核）。家规是路由指令；诚实的一半是事后查岗 + 用户侧开关可见可对账。
- **查岗只覆盖宿主分类为 `origin==='subagent'` 且有父会话的子代理**：并入本插件运行的不记（那是走通了插件）。
- **spawn 窗口打在归一化后的 spec 上**：引擎原 spec 不改（`withActivationParent` 返回副本），扁平层多出的 `parent` 字段对按已知字段读取的宿主服务是惰性多余项；归一化让原始 seam 的任何下游包装都能从同一形状读到 parent（seam 用例就是这么钉的）。

## 4. 已知边界（照实记）

- 隔离真机只在 headless profile 上验了“关掉团队工具后工人照常派出”；headless 没有合成器开关，所以**真机上没跑“打开开关→家规进真实会话”**。该条由真 `Session` + 真安装监听器的单测覆盖（`test/house-rules.spec.ts`、`test/command.spec.ts`、`test/composition.spec.ts`）。
- 进度页渲染用 `test/progress-panel.spec.ts` 的 bundle 直渲染证明（stub React），未另跑浏览器截图。
- 并发块（§11 重跑刷新）18:55 起在共享树上落了未提交的 `test/stale-refresh.spec.ts`（自带类型错误）与 fixture；整树 tsc 现红是它们所致，本块提交态排除该文件后复测为绿（`typecheck.out` §2）。
- soak 里模型重发过一次任务（工具报内部错误但任务已实际派出，见 run2 final 的自述），两条运行都 completed；该重发行为属于 4588692 的调用即返回语义，不是本块改动。

## 5. 门禁（本树实测，Node 26.8.1）

- 13 份相关 spec（team-engine / house-rules / external / progress-panel / progress-tab / block-flag / command / composition / contract-freeze / m3-intake / session-poison-events / client / duty-roster）→ **449 passed，EXIT=0**（`targeted-specs.out`，19:0x）
- `npm test`（build + vitest 全量）→ **130 files / 2274 passed，EXIT=0**（18:41 提交态实测，`full-test.out`）
- `npm run lint` → 228 files，0 errors，EXIT=0（`lint.out`）
- `npx tsc -p tsconfig.json --noEmit` → 提交前 EXIT=0（18:37）；提交态（排除并发块在途文件）EXIT=0（`typecheck.out`）
- 产物：`npm run build` 后 `lib/client.js` 与 `src/client/index.js` `cmp` 字节一致；`npm run verify:lib` → lib 与 src 构建产物 353 文件逐字节一致。
