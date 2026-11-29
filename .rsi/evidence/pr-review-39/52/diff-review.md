# PR #52 逐段审读（head `ccabe66a`）

审读对象为本轮重新抓取的 `pr52.diff`（292 行）与 `/tmp/pr52-rev-B2Af`（`git worktree --detach ccabe66a`）中的完整源码。行号均指 PR head `ccabe66a` 的 `src/external.ts` / `test/external.spec.ts`。

## 0. 改动清单（5 文件，+127 / −6）

| 文件 | 增/删 | 性质 |
| --- | --- | --- |
| `src/external.ts` | +48 / −2 | 唯一实质改动 |
| `test/external.spec.ts` | +30 / −0 | 新增 1 个容量用例 |
| `lib/external.js` | +51 / −6（含 sourcemap 注释行） | 构建产物 |
| `lib/external.js.map` | +1 / −1 | 构建产物 |
| `lib/external.d.ts.map` | +1 / −1 | 构建产物 |

`package.json`、`package-lock.json`、`tsconfig.json` 在 `55ea5e1` 与 `ccabe66a` 间零差异（`git diff --stat 55ea5e1 ccabe66a -- package.json package-lock.json tsconfig.json` 输出为空）。无公开 API 变化，故 `lib/external.d.ts` 未变，符合预期。→ CONFIRMED

## 1. `src/external.ts` 逐段审读

### 1.1 新增判定函数 `childCanBeRetired`（:319–322）

```
/** A settled child can be retired; an in-flight child must keep its slot until it ends. */
function childCanBeRetired(child: TrackedChild): boolean {
  return child.closed || (child.settled && !child.synthetic)
}
```

- `TrackedChild`（:289–302）的 `settled` = 「已被 `turn/end` 结清」、`closed` = 「该子行的 run 已关闭，后续事件不再写入」、`synthetic` = 「本层自己开的 run」。
- 三条退役许可路径，各自都对应「记录已写全」：
  - `closed === true`：`closeRun()`（:551–559）在 `PROGRESS_RUN_END` 落盘成功后置位，行已收口；
  - `settled === true && !synthetic`：`settle()`（:562–573）在 `PROGRESS_AGENT_END` 落盘成功后置位，加入式（joined）子行的记录由工作流自身的 run 收尾，本层不需要再写 `RUN_END`；
  - 合成行（`synthetic === true`）`settle()` 会紧接着 `closeRun()`，因此合成行最终也是 `closed === true` 才可退役——「只置 settled 未关 run」的合成行不会被退役。
- 在飞子行（既未 settle 也未 close）三条都不满足 → **不会被退役**。这正是本 PR 要修的缺陷面。→ CONFIRMED（源码逐行）

### 1.2 退役记忆 `retiredChildren` / `retiredChildOrder` / `rememberRetiredChild`（:339–341、:387–395）

- `Set` 负责 O(1) 判定，`string[]` 负责 FIFO 淘汰，二者同增同删。
- 上限 `EXTERNAL_CHILD_LIMIT * 8` = `32 * 8` = **256**（:392），与同文件既有 `claimedOrder`（:458，同为 `EXTERNAL_CHILD_LIMIT * 8`）完全同款写法。
- 超出后 `shift()` 最旧 id 并从 Set 删除 → **内存有界**，不会随子代理总量增长。→ CONFIRMED（:388–395）

### 1.3 槽位申请 `reserveChildSlot`（:403–415）

```
if (children.has(childId)) return true          // 已跟踪，直接放行
if (retiredChildren.has(childId)) return false  // 已退役，拒绝复活
if (children.size < EXTERNAL_CHILD_LIMIT) return true
for (const [oldestId, oldest] of children) {    // 满槽：只退役可退役的最旧行
  if (!childCanBeRetired(oldest)) continue
  children.delete(oldestId); rememberRetiredChild(oldestId); return true
}
return false                                     // 全在飞 → 不建行
```

- 遍历 `children`（`Map` 插入序）→ 退役「最旧且可退役」的行，而不是基线的「无条件删最旧」。
- 全在飞时返回 `false`，调用方不建行，**同时也不删除任何在飞行**。→ CONFIRMED

### 1.4 唯一入表点改为 `children.set`（:496–501、:531）

`openChild` 开头先申请槽位，失败即告警并返回：

```
if (!reserveChildSlot(childId)) {
  warnOnce('external-child-capacity', `foreign-child tracking reached its ${EXTERNAL_CHILD_LIMIT}-child active limit; waiting for a tracked child to settle before admitting another`)
  return undefined
}
```

末尾由 `rememberBounded(children, childId, child, EXTERNAL_CHILD_LIMIT)`（基线「到上限即删最旧」）改为 `children.set(childId, child)`（:531）。

**容量不变式 `children.size <= EXTERNAL_CHILD_LIMIT`（32，:75）仍成立**，分三种情形：

| 进入 `openChild` 时 size | `reserveChildSlot` 行为 | 入表后 size |
| --- | --- | --- |
| `< 32` | 直接 `true` | `size+1 ≤ 32` |
| `= 32` 且存在可退役行 | 删 1 → `31`，返回 `true` | `32` |
| `= 32` 且全在飞 | 返回 `false`，提前 `return undefined` | 不变（仍 `32`） |

`children` 的写点全集（`grep -n 'children\.\(set\|delete\|clear\)'`）：`:409` 退役删除、`:531` 入表、`:625` disposed 删除、`:654` dispose() 清空。**不存在绕过 `reserveChildSlot` 的插入点**。→ CONFIRMED

补充：`children.set` 处 id 必为新 id——`openChild` 唯一调用点是 `:605`，其前身 `children.get(sessionId)` 已判 `undefined`；`reserveChildSlot` 的 `has(childId)` 分支属防御性写法，不会造成「同 id 覆盖导致 size 不变但行重建」。→ CONFIRMED

### 1.5 `observe` 早退（:594）

`if (isClaimed(sessionId) || retiredChildren.has(sessionId)) return`——已退役 id 的后续事件在**进入 `openChild` 之前**被丢弃，因此不会出现「退役 → 迟到事件 → 再开一行」的复活。注意这也意味着退役 id 不会走到 `:500` 的容量告警，不会产生误导性日志。→ CONFIRMED

### 1.6 `disposed` 登记退役（:618–627）

`children.delete(childId)` 后立即 `rememberRetiredChild(childId)`，且**在 `if (child.closed) return` 之前**——即使行早已闭合，其 id 也进入退役集合，防止 `session/disposed` 之后仍有迟到事件重开一行。→ CONFIRMED

### 1.7 `dispose()` 清理（:653–657）

`children.clear()` / `runs.clear()` 之后补 `retiredChildren.clear()` 与 `retiredChildOrder.length = 0`，与 `claimed` / `claimedOrder` / `warned` 同批清理，无跨实例泄漏。→ CONFIRMED

### 1.8 无死代码

`rememberBounded` 在改动后仍被 `runs` 使用（:421 `rememberBounded(runs, sessionId, fresh, EXTERNAL_SESSION_LIMIT)`），未留孤儿函数；`tsc --noEmit` 与 `oxlint` 均无相关告警。→ CONFIRMED

## 2. `test/external.spec.ts` 逐段审读（:266–293）

新增用例：`keeps active child rows tracked at the limit and only admits an overflow child after a slot frees`。四步：

1. `setUp()` 建父会话，先建 1 个在飞子行 `child-active-first`（只有 `turn/start`，未结束）；
2. 再建 `EXTERNAL_CHILD_LIMIT`（=32）个子行 `child-active-0…31` → 触顶，其中最后一个因全在飞被拒；
3. 再发 `child-active-overflow` 的 `turn/start` → 仍被拒；
4. 让 `first` 发 `turn/end`（结清，腾出槽位）→ overflow 的 `assistant/message` 此时被准入。

断言三件事：`firstStarts`（该 id 的 `PROGRESS_AGENT_START`）长度 **1**、`firstEnds`（对应 `runId` 的 `PROGRESS_AGENT_END`）长度 **1**、`overflowStarts` 长度 **1**。

- 断言「`firstStarts` 为 1」直接钉住缺陷：基线在触顶时删掉仍在飞的 `first`，等 `turn/end` 到来时 `children.get` 为空 → 重新 `openChild` → 同一子代理出现**第二条** `PROGRESS_AGENT_START`。负控实测正是这个断言失败（`expected [ { …(2) }, { …(2) } ] to have a length of 1 but got 2`，见 `logs/neg-control-spec-on-base-005622.txt`）。
- 断言「`firstEnds` 为 1」保证修复没有走向另一极端（用 `retiredChildren` 把已结清行的结束事件也吞掉，导致行永远停在「进行中」）。
- 断言「`overflowStarts` 为 1」证明满槽拒绝是**可恢复**的，不是永久丢弃。
- 用例只依赖公开导出 `EXTERNAL_CHILD_LIMIT` / `externalRunId` / `PROGRESS_AGENT_START` / `PROGRESS_AGENT_END`，未断言内部实现细节，不脆。→ CONFIRMED

本轮实测：PR head 上该 spec `19 passed (19)`，退出码 0（`logs/gate-spec-005545.txt`）；同文件覆盖到基线 `55ea5e1` 后 `1 failed | 18 passed`，退出码 1（`logs/neg-control-spec-on-base-005622.txt`）。→ CONFIRMED（负控有效，用例非空转）

## 3. 三个 `lib/` 产物的同步一致性

- `npm run verify:lib` 在 PR head 的隔离 worktree 内输出 `lib/ at ccabe66 is the build of src/ at ccabe66 (357 files, byte-identical)`，退出码 `VERIFYLIB_EXIT=0`（`logs/gate-verify-lib-005557.txt`）——即 PR 提交的 `lib/` 恰为同批源码的构建结果，**不存在「源码改了、产物忘更新」的陈旧产物**。
- 抽查 `lib/external.js`：`reserveChildSlot` / `childCanBeRetired` / `rememberRetiredChild` 共出现 7 处，且新告警文案 `external-child-capacity … waiting for a tracked child to settle` 在 `:444` 出现，与源码一一对应。
- `lib/external.js.map` / `lib/external.d.ts.map` 各只有 1 行变化（sourcemap 内的源码哈希/映射），与「只改实现、不改类型签名」一致。→ CONFIRMED

## 4. 任务书审查要点的逐条回答

| 要点 | 结论 | 依据 |
| --- | --- | --- |
| 容量不变式 `size <= EXTERNAL_CHILD_LIMIT` 是否仍成立 | **成立**，32 上限不变，入表点唯一且必经槽位申请 | §1.4 |
| 只允许已结束的行被退役 | **成立**，`childCanBeRetired` 三条许可均要求 `closed` 或「已 settle 的加入式行」，在飞行被排除 | §1.1 |
| `retiredChildren` 是否有界 | **有界**，上限 `32*8=256`，FIFO 淘汰，与 `claimedOrder` 同款 | §1.2 |
| 满槽只告警一次是否造成静默丢弃 | **不是静默**：`warnOnce` 至少告警一次；且丢弃的是「新行的开启」而非已有记录，后续事件仍会重试准入（负控第 4 步已验证恢复）。代价见 §5 R2 | §1.3、§2 |
| `lib/` 产物与源码是否同批更新 | **是**，357 文件逐字节一致 | §3 |

## 5. 残留风险（记录在案，均不构成退回理由）

| 编号 | 风险 | 影响面 | 判断 |
| --- | --- | --- | --- |
| R2 | 32 条全部在飞时，新子代理暂不建行，需等槽位释放后由后续事件补开；若该子代理此后不再发事件，则这一行不出现 | 仅容量持续打满时 | 基线在此处是「删在飞行再补写」，修复后不再破坏已有行；属取舍而非回归 |
| R3 | 退役记忆 256 条，超出后最旧 id 被遗忘，理论上仍可能补出一行 | 需同一进程内先发生 256 次退役 | 有界内存的常规取舍，与既有 `claimedOrder` 一致 |
| R4 | 先申请槽位、后做 `sessionOf(parentId)` 等校验；后续 `return undefined` 时刚腾出的已结束行已被删除 | 被删的必然是 `settled`/`closed`，记录已写全 | 不丢已写进度；该 id 进退役集合，迟到事件不会再补一行 |
| R6 | 退役后迟到事件被 `observe` 静默忽略，该子行不会再有新行 | 仅限已被容量淘汰或已 disposed 的子代理 | 与 R2 同源取舍，未触发容量时不受影响 |
