# PR #51 逐文件 diff 审查

diff 来源：[pr51.diff](pr51.diff)（`gh pr diff 51`，115 行）。diffstat：5 文件 +57/−4。

## 1. `src/taskboard/store.ts`（+18/−1，唯一逻辑改动）

**意图**：`clearAbandonedLock()` 原本只要锁文件 mtime 超过 `lockStaleMs` 就 `rm` 回收。新逻辑在「年龄已过期」之后，先读锁文件里记录的 owner PID：

- `Number(ownerText.trim())` 不是安全整数或 `<= 0` → `return false`（不回收，fail closed）；
- 否则 `process.kill(ownerPid, 0)`：进程还活着 → `return false`；抛 `ESRCH`（进程不存在）→ 继续走 `rm` 回收；其它错误码（如 `EPERM`）→ `return false`（fail closed）。

**风险**：
1. **活进程持有的锁不再被抢** —— 这正是 PR 主张的行为，探针 C 证实（PR head 拒绝、基线回收），见 [logs/probe-pr-head.log](logs/probe-pr-head.log)。
2. **不可解析/空/负 PID 的锁永不回收且无上限** —— 基线按年龄回收，新代码对这类内容一律 `return false`，且没有任何时间上限兜底。空锁文件有一条可复现的产生路径（见第 3 点），探针 A/B/E 与 permanence 探针证实：PR head 上 mtime 拨到 3600 秒前连试 3 轮仍 `io`、锁始终在；基线首轮即回收。见 [logs/probe-empty-lock-permanence.log](logs/probe-empty-lock-permanence.log)。
3. **`withLock` 写 PID 失败会遗留空锁** —— `withLock` 先 `open(lockFile,'wx')` 建文件，再 `handle.writeFile(pid)`；若写失败（如 ENOSPC）或进程在两步之间被 SIGKILL，异常直接抛出，`finally` 只 `close` handle、不删刚建的文件，留下一个空锁；新代码对空内容 `return false`，该锁永久阻塞。代码位置 `src/taskboard/store.ts:512-543`（withLock）与 `:546-570`（clearAbandonedLock）。
4. **PID 复用** —— 若锁内 PID 被无关活进程复用，`process.kill(pid,0)` 成功会被当成「持有者仍活着」而拒绝回收。本 PR 未处理，属同批 #56 范围，仅作对照记录，未扩大本任务范围。

## 2. `lib/taskboard/store.js`（+19/−1）

`src/taskboard/store.ts` 的转译产物，逻辑与第 1 节一一对应（新增 `readFile`/`Number`/`process.kill` 探活/`ESRCH` 判定）。`verify:lib` 已判 357 文件逐字节一致，见 [logs/verify-lib.log](logs/verify-lib.log)。

## 3. `lib/taskboard/store.js.map`、`lib/taskboard/store.d.ts.map`（各 1 行）

source map 随源码改动重新生成，仅映射串变化，无独立逻辑。

## 4. `test/taskboard.spec.ts`（+20）

新增用例 `does not reap an old-looking lock while its owner process is still alive`（约 :574-593）：

- 用 `spawnWriter(dir,'hold-lock',...)` 起真实子进程持锁，等它写出第一行进度；
- 以 `lockStaleMs:80 / lockTimeoutMs:50` 打开 board，故意等 120ms 让锁「看起来过期」；
- 断言 `create` 得到 `io` 错误、锁仍在、board 仍为空。

**风险/缺口**：
1. 只覆盖「活 PID」这一种边界，**未覆盖**空锁/垃圾/负 PID 的不可恢复场景（第 1 节风险 2、3）。
2. 负控已证实该用例真锁住 PR 行为：把本 PR 的 spec 覆盖到基线 `55ea5e1` 上跑，1 失败 26 通过（挂点 `test/taskboard.spec.ts:585`），见 [logs/negctrl.log](logs/negctrl.log)；PR head 上 27/27 通过，见 [logs/spec.log](logs/spec.log)。

## 5. 与标题/描述一致性

- 标题 `fix(taskboard): do not reap locks owned by live processes` 与实现相符：活进程锁不再被回收（探针 C）。
- 描述缺口：未说明「不可解析锁内容一律 fail closed、且无时间上限」，也未提 `withLock` 写锁失败会遗留空锁。这不是标题错误，而是描述未覆盖新引入的边界行为。
