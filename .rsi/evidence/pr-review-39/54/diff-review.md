# diff 逐段审读 —— PR #54

审读对象：`git diff 55ea5e1 ba6136cc8878`（源码与测试见 `logs/pr54-src-test.diff`，全量见 `pr54.diff`）。
行号一律指 **head `ba6136cc…` 上的行号**，除注明「基线」处。

## 0. 一句话

`mark-blocked` 撞上一个已经是 `blocked` 的行，过去由存储层抛异常（实测为 `TaskboardError: task … cannot block from status blocked`），现在在策略层提前返回一条结构化拒绝 `invalid:already-blocked`，不再抛、不再覆盖原 blockedReason。

## 1. `src/dispatcher/policy.ts`（+9，两处）

### 1.1 新增错误码成员（第 100 行）

`DispatcherRefusalCode` 联合类型里加了一个成员 `'invalid:already-blocked'`，位置在 `'invalid:not-pending'` 之后、`'invalid:bad-intent'` 之前。全局搜过，基线代码里没有任何地方出现过 `already-blocked`（`git grep -n "already-blocked" 55ea5e1` 无输出），所以这是个全新码，不存在与旧码撞名的可能。加进联合类型是必要的：`dispatcher.spec.ts` 里断言 `decision.code === 'invalid:already-blocked'`，不写进类型就过不了 `tsc`——而 tsc 在 head 上退出 0（`gate.md` §1），说明改全了。

### 1.2 拒绝分支（第 328–335 行，`case 'mark-blocked'` 内）

插在 `completed` 拒绝（第 326 行）和 `running` 拒绝（第 327 行）之后、`reason.trim() === ''` 检查之前：

```ts
if (current.status === 'blocked') {
  return refusal(
    intent.op,
    'invalid:already-blocked',
    `dispatcher refused mark-blocked on task "${intent.id}": it is already blocked; use reassign to return it to pending before another attempt`,
    intent.id,
  )
}
```

三点值得记下：

- **返回，不是抛。** `refusal()`（`src/dispatcher/policy.ts` 第 159 行）只构造 `{ ok: false, op, id, code, message }`。所以新路径是「安静地交回一条拒绝记录」，不是「抛错」。这与文件里既有的 `completedRefusal`／`runningRefusal`／`invalid:not-pending` 完全同构。
- **顺序在 reason 校验之前。** 一个已 blocked 的任务带空 reason 再 block 一次，得到的是 `already-blocked` 而不是 `bad-intent`；`completed`／`running` 两个拒绝同样排在 reason 校验之前，所以这是延续既有次序，不是新发明的规则。
- **消息里给了出路。** 句子点名 `use reassign to return it to pending before another attempt`，与 `update-pending` 那条老拒绝（第 281 行：`blocked tasks go through reassign`）口径一致。`reassign` 走的是 session 的 requeue 分支（`src/dispatcher/session.ts` applyEffect，第 421–425 行「blocked/failed 先 requeue 再 assign」），所以这条出路是真的能走通的路，不是说说。基线里就有一条用例钉着这条路：`clears the stale block reason when a blocked task is reassigned`（`test/dispatcher.spec.ts`，本轮跑绿）。

## 2. 拒绝语义会不会破坏既有调用方

这是本 PR 唯一的语义变更点，分三层查。

### 2.1 旧行为到底是什么（不是「覆盖写」，是「抛」）

改动前，`mark-blocked` 撞到 blocked 行时策略层是放行的，真正处理在 session：

- `src/dispatcher/session.ts` `applyEffect`：`current.status === 'pending'` 才 claim，blocked 行不进 claim 分支，直接落到 `board.blockTask(effect.id, detail)`（`src/dispatcher/session.ts` 第 446 行附近）。
- `src/taskboard/store.ts` `blockTask`（第 388 行起）要求 `status === 'in_progress'`，否则 `throw new TaskboardError('invalid-transition', …)`。
- `session.handle`（第 310–327 行）与 `handleRaw`（第 335–352 行）对 `applyEffect` **没有 try/catch**。

所以「再 block 一次」过去是把一个 `TaskboardError` 从 `handleDispatcherIntent` 抛给调用方。这不是推测，负控实测到了同一条栈（`logs/gate-spec-on-base.txt`）：

```
TaskboardError: task blocked-twice cannot block from status blocked
 ❯ src/taskboard/store.ts:392
 ❯ DispatcherSession.applyEffect src/dispatcher/session.ts:446
 ❯ DispatcherSession.handle src/dispatcher/session.ts:324
 ❯ test/dispatcher-board.spec.ts:123
```

也就是说 PR 描述里说的「从覆盖写改为拒绝」并不准确：**旧行为不是覆盖写，是抛异常**。真正的变化是「抛 → 返回拒绝」。这让改动比描述里更安全：没有任何既有调用方在依赖「覆盖写成功」这种语义，因为它压根没成功过。

### 2.2 谁会受影响

- `mark-blocked` 在 `src/` 里的全部出现集中在 `src/dispatcher/policy.ts`、`src/dispatcher/session.ts`、`src/dispatcher/board-reader.ts` 的注释里；除 `src/dispatcher/` 自己，`src/` 下没有任何文件 import 它（`grep -rn "dispatcher/" src/ --include=*.ts` 只命中一条注释）。
- 插件对外只有两个入口：`package.json` 的 `main = lib/index.js`，`exports` 只开 `.` 与 `./client`。`src/index.ts` 里没有 `dispatcher`／`taskboard` 字样（`grep -n "dispatcher\|taskboard" src/index.ts` 无输出），`lib/index.js` 里 `dispatcher` 出现 0 次。`exports` 又是封闭表，外部拿不到 `lib/dispatcher/policy.js` 这个深层路径。
- 结论：能观察到这条拒绝的只有仓库内的两个 spec 和直接改这个模块的人。没有引擎侧、面板侧、命令侧的调用方会因为「抛变返回」改行为——它们本来就不在这个调用链上。

### 2.3 新行为的形状

- 抛错消失：`ok: false` + `code: 'invalid:already-blocked'` + 固定消息，`handle` 正常 resolve。`dispatcher-board.spec.ts:110` 的新用例标题就写着 `without throwing or changing its reason`，断言 `second.ok === false`，随后 `matchObject({ status: 'blocked', blockedReason: 'first reason' })`。
- 原 blockedReason 不被覆盖：拒绝发生在 `applyEffect` 之前（`handle` 里 `if (decision.ok) await this.applyEffect(...)`），一次写都没发生。
- 幂等性口径：选了「显式拒绝」而不是「静默成功返回既有条目」。这与本模块的既有约定一致（`completed`／`running`／`not-pending` 全是显式拒绝），也比静默成功更有信息量——调用方能从 code 分辨「这次没写进去」。代价是：一个把 mark-blocked 当幂等写用的外部脚本会开始拿到 `ok:false`。考虑到 2.2 的封闭性，这个代价目前只落在仓库内。

## 3. `test/dispatcher.spec.ts`（+11，第 89–99 行）

纯策略层用例：`reader({ id: 'task-blocked', status: 'blocked' })` + `decideRawIntent({ op: 'mark-blocked', reason: 'another reason' })`，断言 `ok === false`、`code === 'invalid:already-blocked'`、`message` 含 `reassign`。

评：这条钉的是**策略层的返回值**，不碰存储层，正好是本次改动新增的那段代码的最小证据。断言 `message` 含 `reassign` 也把「给出的出路」钉住了——将来有人改文案顺手删掉出路提示会红。

## 4. `test/dispatcher-board.spec.ts`（+27，第 110–136 行）

走完整会话路径 `createDispatcherSession()` → `handleDispatcherIntent`：
create `blocked-twice` → 第一次 mark-blocked（`first reason`，断言 `ok === true`）→ 第二次 mark-blocked（`replacement reason`，断言 `ok === false`、`code`、且 `session.get('blocked-twice')` 仍是 `{ status: 'blocked', blockedReason: 'first reason' }`）。

评：
- 这是**唯一一条能同时证明「不抛」和「不覆盖」的用例**——策略层用例只能证明返回值，这条走了真实存储。"without throwing" 不是标题里的装饰：基线跑这条，红点就是 `TaskboardError`（见 `logs/gate-spec-on-base.txt` 的 [1/2]），说明它确实把「过去会抛」这件事钉成回归。
- 用例自己断言了 `blockedReason` 仍是 `first reason`，也就是把「拒绝不写盘」这个不变量钉住了，不依赖实现细节。

## 5. 负控：两条新用例是否真锁住行为

基线与本 PR 的差异只有 `src/dispatcher/policy.ts` 9 行 + lib 产物；把本 PR 的两个 spec 覆盖到基线 `55ea5e1` 的 worktree（文件 sha 与 head 版本逐字节相同，见 `gate.md` §5）后跑同一命令：

| 用例 | 基线结果 | head 结果 |
| --- | --- | --- |
| `dispatcher.spec.ts` › refuses to mark an already-blocked task again | FAIL：`expected true to be false`（基线策略放行，`ok === true`） | PASS |
| `dispatcher-board.spec.ts` › refuses a second mark-blocked… | FAIL：`TaskboardError: task blocked-twice cannot block from status blocked` | PASS |
| 其余 23 条 | PASS | PASS |

两个 spec 只各有 1 条新用例、都红在基线上、都绿在 head 上，其余 23 条两边都绿。所以这两条新用例锁的正是目标行为，且没有顺带改动别的语义。

## 6. `lib/dispatcher/policy.*` 四个产物

| 文件 | 变化 |
| --- | --- |
| `lib/dispatcher/policy.d.ts` | +1/−1：`DispatcherRefusalCode` 联合里加 `'invalid:already-blocked'` |
| `lib/dispatcher/policy.js` | +3：第 207 行起就是第 1.2 节那段守卫（编译后同形） |
| `lib/dispatcher/policy.d.ts.map` | 映射偏移跟随 |
| `lib/dispatcher/policy.js.map` | 同上 |

一致性用 `npm run verify:lib` 验（head 隔离树内），退出码 0，输出：

```
client bundle assembled: 479845 bytes → src/client/index.js
client bundle: 488449 bytes → lib/client.js
lib/ at ba6136c is the build of src/ at ba6136c (357 files, byte-identical)
```

357 个文件逐字节一致，说明这四个产物不是手改的，是同一批构建出来的；`.d.ts` 里新码已入联合类型，`tsc` 也过了，所以产物与源码同源同版。

## 7. 记录在案的两条观察（不构成退回理由）

1. **消息措辞对 `failed` 行略宽。** `board-reader.ts` 的 `mapStatus` 把存储层的 `failed` 也读成 dispatcher 的 `blocked`（注释明写「dispatcher 没有 failed 这个状态」）。所以一个底层是 `failed` 的行再被 mark-blocked，会收到「it is already blocked」。给出的出路（reassign）对 `failed` 同样有效（session 的 requeue 分支接受 blocked|failed），所以指引没错，只是词不准。dispatcher 侧没有第二个词可用，这属于既有词汇表的限制，不是本次引入。
2. **没有 CHANGELOG 条目。** PR 没碰 `CHANGELOG.md`。仓库是发版时统一写：`CHANGELOG.md` 有 `[Unreleased]` 段，最近的 v0.13.68 由一条 `release: v0.13.68 …` 提交成段；同一批的另一个修复 PR（#53 `fix/bound-global-block-previews`）也只动 `src/block/*`、`lib/block/*`、`test/block-preview.spec.ts`，没有 changelog。所以按本仓库惯例这不算缺件；提醒一句：这是一条行为可见的修复（重复 block 从抛错变成拒绝），发版写 changelog 时别漏。
