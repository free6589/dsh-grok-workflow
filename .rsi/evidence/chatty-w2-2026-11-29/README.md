# 主会话可沟通（w2-chatty）证据 — 2026-11-29

- 块：`w2-chatty`（wave 0），标题「主会话可沟通」
- 需求来源：`.rsi/evidence/pending-requirements-2026-11-29.md` §2
  「主会话保持可沟通：插件干活时，主会话随时能说话、能打断、能改主意，不用等活儿干完。活儿丢后台干，前台指挥。」
- 代码基线：HEAD `d1ff68ef5bb6a4c06fa30e2320af90eab4a55f2a`（`main`，工作树干净，另有 lead 的未跟踪待办文件）
- 结论：**这条要求已在产品里落地并发行**（`src/steering-inbox.ts`，决策 `D-162`；提交 `96ef27e` 自 `v0.13.42` 起在发行线，
  HEAD 中存在）。本轮**不改产品代码**，只出证据链：产品机制 + 当前树确定性测试 + 本会话真跑的前后台分离演示 + 引历史真机 soak。

标签：`CONFIRMED` = 本轮读过源码/跑过命令/实测到；`HYPOTHESIS` = 未验；`NOT_RUN` = 没跑。

---

## 1. 前后台是怎么分开的（两层，互相独立）

「活儿丢后台干，前台指挥」在本项目里是**两层**，本轮两层都验：

### 层 A · 插件跑中插话（产品层，`D-162`）

工作流用一次同步工具调用 `grok_workflow` 跑（`src/index.ts:347` 把 `steering.sessionId` 传进 `runWorkflow`，
工具 `execute` 里 `await runWorkflow(...)`）。这期间**调用它那一轮是被占着的**；但宿主照样接收用户新打的消息：

| 环节 | 在哪 | 做什么 |
| --- | --- | --- |
| ① 宿主事件 | `src/steering-inbox.ts:36` `STEERING_INBOX_EVENT = 'agent/inbox/inserted'` | 一条消息被 splice 进活收信箱的瞬间，宿主同步发此事件（工具调用还在跑也发） |
| ② 入队 | `src/steering-inbox.ts:121` `installSteeringInbox()` → `:146 handle` → `:151 steeringForSession(sessionId)` → `:160 queue.push()` | 按**会话 id**找那次运行的活队列，把**真人一句**（`role==='user'` 且 `source.kind==='user'`）排进去；来源白名单，不删不改原消息 |
| ③ 队列 | `src/steering.ts:56` `class SteeringQueue` / `:79 push` / `:99 take` | 有界队列（丢最旧、记条数），`take()` 供且仅一次取用 |
| ④ 边界拉取 | `src/steering.ts:22` `STEERING_TOOL_NAME='grok_replan_intents'`；`src/index.ts:383` 注册 | 边界规划子用 run token 调一次，拿走队列里的要求 |
| ⑤ 并入 | `src/replan.ts`（`merge`，见 `test/replan.spec.ts`） | 把要求并进**尚未启动**的波；已结算/在跑的不动；开关 `replan` 关则整层惰性 |
| ⑥ 开/关 | `src/run.ts:1012 mintSteeringToken` / `:1453 openSteering` / `:1731 closeSteering` | 队列生命周期 = 那次运行，`finally` 关，早退不漏 |
| ⑦ 开关 | `src/config.ts:172 DEFAULT_REPLAN = true`；`:676` schema | 默认打开：跑中消息立刻并入活计划；关掉则每条消息另起一轮 |

关键性质（`D-162`，`CONFIRMED` 于源码注释）：这条通道**不吞消息**——消息不删、不改，仍留在收信箱，运行结束后
**仍按普通一轮被回复**。所以用户「随时能说话、能改主意」：话进得了那次运行、也进得了对话本身。

### 层 B · 宿主级后台作业（DSH 原语）

任何长任务都可用 `run_in_background` 起，**立刻**拿 job id 归还前台；前台照常做事/说话，完成后再
`job_output` 收。这是「活儿丢后台干，前台指挥」的通用形态。§4 是本轮亲手真跑的一次。

---

## 2. 当前树确定性证据（`CONFIRMED`，本轮实跑）

命令（块内只跑相关两文件，全量 `npm run ci` 留给发版，`AGENTS.md` §12）：

    TMPDIR=$PWD/.tmp npx vitest run test/steering-inbox.spec.ts test/replan.spec.ts

结果（完整转录 `tests-run.txt`）：

    ✓ test/replan.spec.ts (25 tests) 1034ms
    ✓ test/steering-inbox.spec.ts (14 tests) 407ms
    Test Files  2 passed (2)
         Tests  39 passed (39)
    TEST_EXIT=0        # 见 tests-run.txt 首尾时间戳：09:10:16 → 09:10:21

关键用例（正反两面，证明「消息→边界拉取」这条链，也证明开关关了就惰性）：

- `test/steering-inbox.spec.ts:332`「hands the message from the inbox to the boundary pull, and closes with the run」→ 通过
- `test/steering-inbox.spec.ts:354`「queues nothing when the replan switch is off, whatever arrives」→ 通过
- `test/replan.spec.ts`「hands the boundary planner the live token, then closes the queue with the run」→ 通过

机制确在 HEAD / 发行线：

- `git cat-file -e HEAD:src/steering-inbox.ts` → **PRESENT**
- `src/config.ts:172` → `DEFAULT_REPLAN = true`
- `git tag --contains 96ef27e` → 最早 `v0.13.42`，共 24 个发行 tag 含此机制

---

## 3. 产品层真机直证（历史，隔离档案，live 未碰）

来源：`.rsi/evidence/inbox-steering-2026-11-26/`（`D-162` 的真机 soak）。原文摘录见本目录 `prior-soak-excerpt.txt`。

- 根会话事件序：`seq 18 tool/call grok_workflow` → `seq 29 agent/inbox/spliced target=next-step`（正文正是跑中打的那句）
  → `seq 67 tool/result`。**消息在工具调用还在跑时进入同一轮下一步**（`CONFIRMED`）。
- 探针 bundle：`2026-11-25T18:21:28.586Z inserted sourceKind=user` 落根会话。
- 边界子 `grok_replan_intents`（`seq 17`，token `steer-mwwg8rzu-1`）拉回同 `atMs 1795630888586`（=18:21:28.586Z）的 intent
  ——从收信箱事件到队列到边界 pull，一条链（`CONFIRMED`）。
- 运行 **COMPLETED**（3 任务 / 3 波）；那条插话随后仍按普通一轮被回复（`4263 − 396 = 3867`）。
- 界面截图：`soak/w3-composer-while-running.txt`（“深度求索中，用时 53秒”时输入框已有新话）、`soak/w5-done.txt`（完成后回复 3867）。

诚实边界（照原文）：该次「把要求并入计划」这一步**因请求形状 bug 被拒**（`replan edit 1 adds a task with no body`，
与本条需求无关）——**投递链通 ≠ 合并成功**。本条要求（跑中能插话、不断线）成立；合并字段形状是另一件事。
环境为 live `web` 档案的只读复制、`DSH_HOME=<scratch>`、端口 3461，live 3080 全程没碰。

---

## 4. 本轮真跑：长任务后台跑，前台在 90 秒里插了 3 次话（`CONFIRMED`，自测）

装置：用 `run_in_background` 起一个 **90.055 秒**的长任务（每 5 秒一个 tick，共 18 tick + DONE）；
同一时段前台做 3 次动作并“插话”，最后 `job_output` 收结果。

原始文件：`bg-meta.txt`、`bg-ticks.txt`、`foreground-interjections.txt`、校验 `verify-foreground-not-blocked.txt`。

| 事件 | 时刻 | 说明 |
| --- | --- | --- |
| BG_START | 09:10:34.152 | 后台长任务开始（job `bash-eea268a237ef4c94`） |
| FG1 | 09:10:42.184 | 前台即时干活（`git rev-parse`+`wc`），**自身耗时 0.005s**，落在 tick 02/03 之间 |
| FG2a | 09:10:49.301 | 前台空等 18s（“用户在看”） |
| FG2b | 09:11:07.304 | 前台插话「把总数也算出来」，落在 tick 07(09:11:04)/08(09:11:09) 之间 |
| tick 01..18 + DONE | 09:10:34.163 … 09:12:04.205 | 后台全程在跑，无中断 |
| BG_END | 09:12:04.207 | 后台结束，`rc=0` |
| FG3 | 09:12:10.646 | 后台已完成后，前台仍响应 |

校验脚本 `verify-foreground-not-blocked.txt` 的输出：

    CHECK 1: every during-run foreground action (3) lies strictly inside [BG_START,BG_END] => PASS
    CHECK 2: the post-run action occurs only after BG_END => PASS
    CHECK 3: foreground quick work returned in 0.005s => PASS (no blocking)
    RESULT: PASS — foreground kept acting at 3 points while the ~90s task ran in the background; it never waited for the task

读法：90 秒的长任务在后台跑，前台在 3 个不同时间点都在动（其中一次是“插话”），**没有任何一次等任务**；
前台即时命令 5 毫秒返回。这就是「活儿丢后台干，前台指挥」的宿主级实证。

---

## 5. 本轮的取舍与没做的（`NOT_RUN`）

- 未在本会话再跑一次**真模型** `grok_workflow` 真机：子代理被 `src/index.ts` 的 `origin==='subagent'` 守卫拒绝调用该工具；
  真机需隔离档案 + 真模型 + 额度，且有触碰 live 风险。产品层真机读数因此**引 §3 的历史 `D-162` soak**（隔离档案、live 未碰）。
- 未改产品代码：能力已发行（`96ef27e` ∈ `v0.13.42`…`v0.13.65`），本轮只出证据，不改 `src/`。
- 未跑全量 `npm run ci`：块内按 §12 只跑相关两文件（39/39 绿）；全量留给发版提交。
- 「可沟通分支」的落地理解：现有产品分支（steering-inbox 通道）即为可沟通通道，已在发行线；本轮交付的是**让这条通道可被核验的证据包**，未另开 git 分支（无产品改动，避免与 lead 的集成冲突/仓库垃圾）。

## 6. 红线（本轮实测）

- 未碰 live（`~/.dsh`、3080）；未重启、未重载、未 kill。
- 未改 `src/`；未建分支；未 `commit`；未 `push`。
- 证据全部落本目录 `.rsi/evidence/chatty-w2-2026-11-29/`，无其它残留（bg 日志、前台日志都在此）。
- 无密钥读写（全程只读 git/源码 + 本地计时）。

## 7. 本目录文件

- `README.md`（本文件）
- `tests-run.txt` — 当前树 `steering-inbox`+`replan` 两 spec 实跑转录（39/39，exit 0）
- `bg-meta.txt` / `bg-ticks.txt` / `foreground-interjections.txt` — §4 真跑原始记录
- `verify-foreground-not-blocked.txt` — §4 校验脚本输出（PASS）
- `prior-soak-excerpt.txt` — §3 历史真机 soak 原文摘录
