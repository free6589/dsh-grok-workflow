# 记忆增量（house-rule-38，落盘时按序并入；由 agent-87 在提交 cc4bdec 后刷新）

## CHANGELOG.md（[Unreleased] 追加一条，英中）
- **工作流开关=家规 / The workflow switch now attaches house rules** —
  开关打开时，插件给这个会话的每条用户消息尾部挂一段固定家规：三条自查（动不动东西 / 超不超过一步 / 要不要验收）、
  分流口径（有一条是→必须走插件后台跑；全否→直接聊；拿不准→走插件）、点名禁走自带团队协作 / 共享任务板 / 裸子代理。
  关掉不挂、点名才用。事前拦不住工具调用，改为事后查岗：开关开着却有外来子代理绕开工作流干活，进度页记一行违规。
  / With the switch on, the plugin appends one fixed rule block to each user-authored message: three self-checks
  (touch things / more than one step / needs acceptance), the routing rule, and the named forbidden roads (built-in
  team collaboration, shared task board, bare subagents). Off attaches nothing; the tool is then used only when named.
  A plugin cannot veto tool calls, so it watches afterwards: a foreign child that works while the switch is on gets one
  violation line on the progress page.

## RESEARCH.md（追加一条源码事实）
- 引擎 spawn spec 的 parent 是双形状：安装版 `@deepseek-ai/dsh-workflow-ptc` 的 `startChild` 把
  `parent` 嵌在 `spec.request.parent`（`label`/`delivery`/`signal` 在顶层），而扁平宿主镜像把它放
  `spec.parent`。spawn 窗口接缝（`src/team-engine.ts` 的 `labeledSubagents`）先用
  `withActivationParent` 把嵌套形状归一化（返回副本，不改引擎原对象），再 `specParentId` 打窗、
  回执处 `claimActivationChild` 认领；两形状都由 `test/team-engine.spec.ts` 的 seam 用例钉住
  （包装原始 seam 采样：打窗 true、认领 false，结束后窗口关、子女认领成立）。

## DECISIONS.md（D-185）
## D-185 · 开关=家规：per-session 家规挂在 `agent/pre-step`，事后查岗记违规（2026-11-29，`fix/bg-only-38`）
- Status: CONFIRMED（本树门禁全绿；隔离真机验了“团队工具关掉工人照常派出”，见 `.rsi/evidence/bg-only-38/house-rule/soak.txt`）
- Decision: `src/house-rules.ts` 在 `agent/pre-step` 给开关开的会话的用户消息尾追加固定规则块（只认会话自己的 mode 记录，与合成器按钮 `source!=='default'` 同口径；跳过子代理/schedule/plugin 来源）；`src/external.ts` 事后查岗：父会话开关开 + 外来子代理无可加入运行 → 写 `PROGRESS_VIOLATION`，进度页折成 `violations` 画一行。
- Alternatives rejected: system prompt 段（加载时一次注册，读不到每会话开关）；事前硬拦（插件无权拦工具调用，章程禁碰内核）；默认值也挂（按钮显示“开”只来自写过的记录，默认挂会与按钮不符）。
- Consequences: 家规是指令不是强制；查岗只覆盖宿主分类为 origin=subagent 且有父会话的子代理；headless 无合成器开关，真机未跑“开开关→家规进真实会话”，该条由真 Session + 真监听器单测覆盖。

## STATE.md（顶部追加一行）
Last updated: 2026-11-29 19:0x +08:00（**开关=家规（fix/bg-only-38）已提交 cc4bdec** — `src/house-rules.ts` 在 `agent/pre-step` 挂三条自查+禁走名单，开关开才挂、只认会话自己的 mode 记录；`src/external.ts` 事后查岗写 `PROGRESS_VIOLATION`，进度页画一行违规；事件 11→12；spawn 窗口接缝修好（安装版引擎 parent 嵌在 request 下，`withActivationParent` 归一化后打窗/认领，seam 用例转绿）；隔离真机 headless 关掉 tool-agent-team 后两次真实 run 均 completed、5 个 origin=subagent 子代理真实干活、违规零误报；门禁 tsc0/lint0err/全量 130 文件 2274 用例全绿；证据 `.rsi/evidence/bg-only-38/house-rule/`）

## HANDOFF.md（顶部追加）
## 2026-11-29 — 开关家规交接（house-rule，`fix/bg-only-38`）
- From: agent-87 · To: lead
- 做了什么：接完上一轮家规半成品并落盘提交 **cc4bdec**（43 文件 +1442/−55）：`src/house-rules.ts`（家规中英正文 + `agent/pre-step` 安装）、`src/index.ts` 安装点、`src/records.ts` `PROGRESS_VIOLATION`、`src/external.ts` 事后查岗、`src/progress-tab.ts` 事件 11→12 与 fold、`src/client/*` 进度页违规行（顺带修掉 ProgressView JSDoc 被插断）、seam 修复（`src/team-engine.ts` `withActivationParent` 双形状归一，team-engine.spec seam 用例 window:true 转绿）、lib/ 全量重建（`npm run build` + `verify:lib` 逐字节一致）、新增 `test/house-rules.spec.ts` 与相关 spec 的计数/契约更新。
- 证据：`.rsi/evidence/bg-only-38/house-rule/`（README/typecheck/lint/targeted-specs/full-test/soak/soak-sessions/memory-lines）。
- 没做：没有替 lead 合并/推送/打 tag；值班表（b2690ff，agent-89）与 §11 重跑刷新（并发在途未提交文件 test/stale-refresh.spec.ts）均未触碰。
- 已知边界（照实记）：并发块的 test/stale-refresh.spec.ts 自带类型错误，整树 tsc 现红；本块提交态用排除该文件的临时 tsconfig 复测为绿（见 typecheck.out）。
- 下一步：lead 验收 cc4bdec 与证据；并发块自行落盘后整树 tsc 恢复绿。
