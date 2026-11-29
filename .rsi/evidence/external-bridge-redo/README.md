# 外部子代理翻译层重做（external-bridge-redo）

分支 `feat/external-bridge-redo`，基于主线 `cb1fa85`（守卫 + 任务灯 + 验收三格，ci 2217 绿）。
需求：`docs`/待办清单 §3 —— 没走本插件引擎开出来的子代理（`subagent` 工具、Agent Teams、技能的无头
agent），进度页也要出现，并且它出的图要看得见；旧会话保持原样。

本块是「重做」：参考已删分支 `e0ec89a` 的做法，但不 cherry-pick，在当前主线重写。

## 一句话结论

外部入口开的子代理现在会以一行「外部子代理」出现在父会话的进度页里，它出的图以缩略图挂在**那条调用行下面**；
本插件引擎自己开的子代理不会重复成两行；没有外部活动的旧会话，一条记录都不多写。宿主侧契约事件从 10 条扩到 11 条。

## 改了什么

| 文件 | 改动 |
| --- | --- |
| `src/external.ts`（新） | 翻译层本体：监听 `session/event`，只译 `origin=subagent` 且有 `parentSession` 的子会话；父会话有未结束的**工作流**运行就并成一行，没有就开 `external:<childId>` 独立运行；收工时独立运行随之关闭。 |
| `src/records.ts` | 新进度记录 `agent-image`（只带附件引用：`attachmentId/mediaType/bytes/width/height/name?`）；`ProgressImageRef`；`PROGRESS_IMAGE_LIMIT=6` / 媒体类型白名单；`rememberOwnedChild`/`isOwnedChild` 登记（写行落地后才认领）。 |
| `src/progress-tab.ts` | 事件白名单 10→11；`ProgressMemberFact.images`；`readProgressImages()` 校验/去重/截断；折叠 `agent-image` 到对应 `seq` 的行。 |
| `src/naming.ts` | `externalSubagentLabel()`（`外部子代理` / `External subagent`），不进脚本 realm。 |
| `src/index.ts` | `ctx.effect(() => installExternalBridge(...))`，随插件卸载摘掉。 |
| `src/client/progress-tab.js` | 镜像白名单 +1；`progressReadImages()`；折叠；`createProgressImageCache`（每个附件一次异步读取、`useSyncExternalStore` 重绘）；`ProgressImageStrip` 画在**调用行内**（`flex:1 1 100% / grid-column:1/-1`，两种布局都在行下）；无 `imageUrl` 服务时整条不画；注册时注入 `imageUrl`。 |
| `src/client/i18n.js` | `progress.panel.images/image/imageFailed`（中英各 3 条）。 |
| `lib/**`、`src/client/index.js` | 重新生成（`npm run build`；index.js 由 9 个分片按序拼回，`lib/client.js` 与之一致）。 |
| `test/external.spec.ts`（新）、`test/progress-tab.spec.ts`、`test/client.spec.ts`、`test/contract-freeze.spec.ts`、`test/session-poison-events.spec.ts`、`test/i18n-parity.spec.ts` | 纯规则 + 真会话接线 + 折叠 + 客户端渲染 + 契约从 10 改 11。 |

## 相对 `e0ec89a` 的修正（为什么要重写而不是照搬）

- **不读废弃 API**：`e0ec89a` 每个事件都 `ownEvents()` 扫父会话日志（该 API 在 dsh 里已标“新代码禁用”，
  且每次 O(n)）。本版改为**从同一条 `session/event` 订阅里**跟父会话的 `run-start`/`run-end`/`agent-start`
  维护开着的运行与已用 `seq`，不再读日志。
- **`turn/end` 归因更全**：`e0ec89a` 只把 `blocked/interrupted` 记 failed，漏了 `error`、`max-tokens` —— 一个
  崩掉的子代理会永远转圈。本版 `completed→completed`、`aborted→cancelled`、`blocked/error/interrupted/max-tokens→failed`、
  `forked/未知→保持等待`。
- **独立运行不互相吞并**：`e0ec89a` 的 `openProgressRunId` 会把本层刚开的 `external:` 运行也当成可并目标，
  第二个外部子代理可能并进第一个的独立运行。本版选目标时排除 `external:` 前缀，一个外部子代理一次独立运行。
- **已并进工作流的子代理中途消失**：本版把它的行补一句 `failed` 收尾（`e0ec89a` 对 joined 子代理直接返回，
  行会永远停在“在做”）；独立运行仍以 `error` 关闭。
- **缩略图画在调用行下**（按需求原文「调用行下缩略图」），而不是 `e0ec89a` 的“整节点一条图带”。

## 契约

`PROGRESS_EVENT_TYPES` 由 10 条固定为 11 条，新增项固定在 `guardian-end` 与 `run-end` 之间：

```
... guardian-end, agent-image, run-end
```

`contract-freeze.spec.ts`（typed 侧冻结 + client 镜像逐条相等）与 `session-poison-events.spec.ts`
（11 条全部在 `plugin:grok-workflow/progress/` 命名空间、且写入全为 ignorable）同改。

## 门禁结果（本机，Node 26.8.1，vitest 4.1.12）

- `npx tsc -p tsconfig.json --noEmit` —— **exit 0**，无输出。证据：[typecheck.txt](./typecheck.txt)
- `npm run lint` —— **0 errors / 14 warnings**（14 条全在未改动的旧 spec 文件里）；改动过的 11 个文件单独跑
  `oxlint` 为 **0 warnings / 0 errors**。证据：[lint.txt](./lint.txt)
- `npx vitest run`（全量）—— **126 个文件 / 2236 个用例全部通过**，exit 0，耗时 161.9s。
  证据：[vitest-full.txt](./vitest-full.txt)
- 相关 spec 单独：`external / progress-tab / contract-freeze / session-poison-events / i18n-parity / client` 全绿
  （133 + 159 用例）。
- `npm run verify:lib`（提交后）—— `lib/ at 88bb099 is the build of src/ at 88bb099 (349 files, byte-identical)`，
  exit 0。证据：[verify-lib.txt](./verify-lib.txt)

## 未做 / 边界

- **真机 soak：NOT_RUN**。本块只在本机跑类型/静态/单测门禁；没有 fork 用户 profile、没有装在隔离 home 里跑真 workflow，
  也没有碰线上 `~/.dsh`。按仓库规约这一步应在合入前由主代理在隔离 home 做一次用户视角冒烟（发消息→看外部子代理那行→看缩略图→切语言）。
- `imageUrl` 上游兼容性：以本机安装的 `@deepseek-ai/dsh-client-ui-conversation` 为准，已核对
  `assembly.d.ts` 有 `imageUrl(sessionId, attachment): Promise<string>`；组合没有这个服务时整条图带不画（旧宿主渲染不变）。
- 技能的无头 agent（如 imagegen 画布 `agents.create({ meta: { origin:'subagent' } })` 且**不带 parentSession**）按需求
  “有父会话才译”被跳过：没有父会话就没有会话可写，这属结构性跳过，不是遗漏。

## 临时文件

生成/调试用的 `/tmp/*.py`、`/tmp/index.new.js`、`/tmp/fulltest.log` 全部在 `/tmp` 之外不在仓库；
仓库内无 `*.log/*.tgz/*.bak` 残留（见最终 `git status`）。
