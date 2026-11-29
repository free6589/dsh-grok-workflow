# PR #51 判定书

- 仓库：`free6589/dsh-grok-workflow`（本地 `/home/fish/projects_mine/dsh-grok-workflow`）
- PR：<https://github.com/free6589/dsh-grok-workflow/pull/51> — `fix(taskboard): do not reap locks owned by live processes`
- 状态：OPEN，非草稿，作者 `free6589`
- head：`d26612e2a8573f9288df2544883f6c0a2e82b1c9`（分支 `fix/taskboard-live-lock-recovery`）
- base：`55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e`（= 当前 `origin/main`，`git merge-base` 同值）
- 规模：5 文件，+57 / −4

## 结论：需改

修复方向正确，且经负控验证确实堵住了一个真实的丢更新竞态。但按现状合入会把「崩溃后能自愈」换成「某些崩溃形态下永久卡死」，与仓库现有明文承诺冲突，因此要求先补两处再合。

需要改的三件事：

1. **回收条件缺一条兜底**：owner 内容为空或不可解析时，锁永远不会被回收，板子进入永久 `io` 失败状态，只能靠人手删除隐藏锁文件解围。实测见 F1。
2. **只凭 PID 判定存活，身份不可靠**：PID 复用（典型场景是崩溃后重启机器）会让一把早已废弃的锁被误判为「活着」，同样永久卡死。实测见 F3。
3. **文档与代码打架**：代码头注释与两份记忆文档仍写着「按 `lockStaleMs` 判废弃并清掉，崩溃不会永久卡死板」，PR 未同步。见 F2。

## 1. 执行环境

记录于 `env.txt`：

- 主机 Node `v26.8.1`、npm `11.19.0`、`Linux 7.2.11-arch1-1 x86_64`；CI 用 Node 22 / 24，引擎要求 `>=22`，差异记录在 §5。
- 隔离区：`.tmp/pr-review-51/clone`（`git clone` 后 `git fetch origin pull/51/head:pr51` 并检出 `pr51`，head 校验为 `d26612e…`）。
- 所有命令均以 `timeout` 包裹（180–600 s），未触碰线上实例与 live `~/.dsh`。

## 2. 改动清单与关键逻辑（逐文件）

原始 diff：`pr51.diff`；统计：`diff-summary.txt`。分支含 4 个提交（含一个"临时生成产物"的 CI workflow 分支内往返，最终树已无该文件，净 diff 仅 5 文件）。

| 文件 | 增/删 | 关键变化 |
| --- | --- | --- |
| `src/taskboard/store.ts` | +17 / −1 | `clearAbandonedLock()`：mtime 超 `lockStaleMs` 后不再直接删锁，改为读锁内 PID、`process.kill(pid, 0)` 探测存活；非 `ESRCH` 一律 fail-closed。catch 内注释改写为「holder 或另一个回收者已删除」。 |
| `lib/taskboard/store.js` | +18 / −1 | 上者的编译产物，逐行对应。 |
| `lib/taskboard/store.js.map` | +1 / −1 | 构建产物。 |
| `lib/taskboard/store.d.ts.map` | +1 / −1 | 构建产物。 |
| `test/taskboard.spec.ts` | +20 / −0 | 新增用例 `does not reap an old-looking lock while its owner process is still alive`（`:574`）：子进程真持锁 → 锁被拖过陈旧阈值 → 第二个 writer 必须失败并保持锁在。 |

关键逻辑点（按 PR head 行号）：

- `src/taskboard/store.ts:552`–`566` 是整段新判断。锁的写入前提成立：`withLock()` 在 `open(...,'wx')` 后写入 `${process.pid}\n`（同文件 `:516`–`:521`），所以「锁文件里有 owner PID」是既有事实，不是新增约定。
- `:559` `if (!Number.isSafeInteger(ownerPid) || ownerPid <= 0) return false`：不可解析 → 视为被锁（无限期）。
- `:561` `process.kill(ownerPid, 0)` 成功 → `return false`（活写者保留排他性，这是修复的正题）。
- `:564` 非 `ESRCH`（如 `EPERM`）→ `return false`（fail-closed，注释已声明）。
- `:567` 只有 `ESRCH` 才落到删锁。
- 原「按年龄删锁」的语义在 `:551` 仍存在（`mtimeMs < lockStaleMs` 时不回收），但超过阈值不再直接删。

## 3. CI 结论与来源

已查证，原始输出 `ci-checks.txt`、`ci-run-api.json`。

- `gh pr checks 51`：`Node 22 pass 1m37s`、`Node 24 pass 1m17s`，无其他 check。
- API `repos/free6589/dsh-grok-workflow/actions/runs/46282937244`：`conclusion: success`、`status: completed`、`event: pull_request`、`head_sha: d26612e2a8573f9288df2544883f6c0a2e82b1c9`（与 PR head 一致）、`head_branch: fix/taskboard-live-lock-recovery`。
- 来源 URL：<https://github.com/free6589/dsh-grok-workflow/actions/runs/46282937244>；job：<https://github.com/free6589/dsh-grok-workflow/actions/runs/46282937244/job/141408995391>（Node 22）、<https://github.com/free6589/dsh-grok-workflow/actions/runs/46282937244/job/141408995681>（Node 24）。
- CI 定义（`.github/workflows/ci.yml`）依次跑 `npm ci`、`typecheck`、`lint`、`build`、`git diff --exit-code -- lib/`、`npm test`、`npm pack --dry-run`，因此「lib/ 与 src/ 一致」与「全量测试」在远端已被门禁覆盖。

## 4. 隔离区门禁结果

在 `.tmp/pr-review-51/clone`（PR head，`npm ci` 退出 0）实跑，逐项原始日志同目录。

| 项 | 命令 | 结果 | 日志 |
| --- | --- | --- | --- |
| 依赖安装 | `npm ci` | PASS（exit 0） | `npm-ci.out` |
| 类型检查 | `npm run typecheck` | PASS（exit 0，无诊断输出） | `typecheck.out` |
| Lint | `npm run lint` | PASS（exit 0，`Found 16 warnings and 0 errors`，228 文件；改动文件无告警） | `lint.out` |
| 构建 | `npm run build` | PASS（exit 0） | `build.out` |
| 提交产物一致 | `git diff --exit-code -- lib/` | PASS（exit 0，无差异） | `lib-artifacts-diff.out` |
| 产物校验 | `npm run verify:lib` | PASS（`lib/ at d26612e is the build of src/ at d26612e (357 files, byte-identical)`） | `verify-lib.out` |
| 相关 spec（整文件） | `npx vitest run test/taskboard.spec.ts` | PASS（27/27） | `taskboard-spec.out` |
| 新用例（按名跑） | `npx vitest run test/taskboard.spec.ts -t 'does not reap an old-looking lock…'` | PASS（1 passed / 26 skipped） | `spec-new-test-pr.out` |
| 新用例负控（把 `src/taskboard/store.ts` 换回 base 再跑） | 同上 | 预期失败，实测 FAIL（`AssertionError: expected false to be true`） | `negctrl-new-test-on-base.out` |
| 全量 `npm test` | — | NOT_RUN（本地按仓库 §12 只跑 typecheck + lint + 改动相关 spec；全量由远端 CI Node 22/24 覆盖且为 success） | — |

负控说明：把 `src/taskboard/store.ts` 临时换回 `origin/main` 版本后，新用例失败，说明它在 base 上确实能抓到这个竞态；换回 PR 版本后通过。这一步只发生在 scratch 克隆内，主工作树与线上实例无关。

Lint 说明：16 条 warning 中无一条落在 `src/taskboard/store.ts` 或 `test/taskboard.spec.ts`（`lint.out` 内检索无该两文件的告警行），故本次改动未引入新告警；CI 的 lint 门禁为 0 error 亦通过。

## 5. 与 main 的冲突检查

原始输出 `merge-conflict-check.txt`、`merge-tree.out`。

- `gh pr view 51 --json mergeable,mergeStateStatus` → `MERGEABLE` / `CLEAN`。
- `git merge-base origin/main pr51` → `55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e`，与 PR 记录 base 相同，分支未落后。
- `git merge-tree --write-tree --messages origin/main pr51` → exit 0，仅输出树对象 `a0b102809ebc3708c5f77543c6b71b75df9eaa8d`，无冲突块、无冲突路径。
- 结论：合并干净，无冲突文件。

## 6. 审查发现

### F1（阻断，需改）空/不可解析的锁永远不会被回收

`src/taskboard/store.ts:559`：owner 内容为空或不是正整数时直接 `return false`，而这个判断位于「已确认 mtime 超过陈旧阈值」之后，且没有任何后续兜底（无更大 TTL、无强制回收、无告警）。空内容锁在真实环境可产生：`open(...,'wx')` 建立 0 字节文件与随后 `handle.writeFile(...)`（`:516`–`:521`）之间存在窗口，进程在窗口内被杀即留下空锁；`writeFile` 失败（如磁盘满）时外层 `catch` 抛 `TaskboardError` 而锁文件已存在且为空，也没有被清理。

实测（`probe-empty-lock-pr.out` vs `probe-empty-lock-base.out`）：同一份「0 字节、mtime 落后 60 s」的锁，

- PR 版本：`STALLED (io: taskboard is held by another writer for longer than 200 ms…)`，锁文件仍在 → 之后每次写都失败，需人手删隐藏文件。
- base 版本：`RECOVERED (created probe)`，锁被回收。

即从「瞬时错误」退化为「永久卡死」。这与仓库明文承诺相反，见 F2。

### F2（阻断，需改）文档仍写着旧契约

PR 只改了内层注释，三处更权威的表述仍成立为事实，现在都与代码不一致：

- `src/taskboard/store.ts:45`–`:47`：「the next writer treats an unreleased lock older than `lockStaleMs` (default 5 s) as abandoned, removes it, and proceeds」。
- `docs/ARCHITECTURE.md:926`–`928`：「The next writer treats an unreleased lock older than `lockStaleMs` (default 5 s) as abandoned, removes it, and proceeds」。
- `docs/knowledge/DECISIONS.md:2654`：「持锁进程被杀留下的锁按 `lockStaleMs`（默认 5 s）判废弃并清掉，因此崩溃不会永久卡死板」。

AGENTS.md §6 要求「durable fact 变了就立刻改记忆」；此处契约已变而文档未动，读者会按旧契约运维（以为崩溃必自愈）。另注：`DECISIONS.md:2655`–`2656` 记的用例数仍是「26 例」，本次变 27 例，属同类漂移。

（`CHANGELOG.md` 未改不视为问题：本仓库惯例由发版提交统一写，例如 `fbb4df0 release: v0.13.68`；同分支内的 fix 提交 `8ea10a6` 也未碰 CHANGELOG。）

### F3（需改）PID 不足以证明「持锁者还活着」

`:557`–`:564` 假定锁内 PID 指向的进程就是原持锁者。PID 会被复用：机器崩溃重启后，陈旧锁里的低位数 PID 很可能落到开机早期某个无关常驻进程上，`kill(pid, 0)` 成功 → 该锁永久不被回收。实测（`probe-reused-pid-pr.out`）：在一把落后 600 s 的锁里写入一个无关 `sleep` 进程的 PID，`openTaskboard` 之后建记录得到 `STALLED (io)`，锁文件仍在——代码无法区分「原写者」与「复用同一 PID 的陌生进程」。

可行的收口方向（择一或组合）：锁内额外记录 `boot_id`（`/proc/sys/kernel/random/boot_id`）或进程启动时间（`/proc/<pid>/stat` 第 22 字段）参与比对；或为「无法验证 owner」设一条远大于 `lockStaleMs` 的硬上限，超限按废弃回收并留痕。前者保持严格性且能真正判定身份，后者是纯兜底但会把 F1 的永久卡死变成有界等待。

### F4（建议）新测试只覆盖了正向路径

`test/taskboard.spec.ts:574` 覆盖「活写者持锁 → 不夺锁」，逻辑扎实（真子进程、SIGKILL 收尾、锁仍在 + 板未变 + `io` 错误，且经负控证明能抓到 base 的缺陷）。缺三类用例：owner 内容为空/不可解析（对应 F1）、owner PID 已不存在但 mtime 仍新、`EPERM` 的 fail-closed 分支。F1/F3 收口时应一并补上对应断言。

### 正向确认

- 修复的真实性已被负控证实：base 上活写者会被夺锁（新用例在 base 失败、在 PR 通过），不是无病呻吟。
- 锁确实携带 PID（`withLock()` `:516`–`:521`），修复前提成立。
- `lib/` 提交产物与源码逐字节一致（`verify:lib` 357 文件字节一致；`git diff --exit-code -- lib/` 空），符合本仓库「产物入库且必须匹配」的规定。
- 未发现同仓库第二份锁实现（`TASKBOARD_LOCK_FILE`/`lockStaleMs` 仅出现于 `src/taskboard/{index,paths,types,store}.ts` 及其 `lib/` 产物），改动面无遗漏。
- 全仓库无新增 lint error，无新增告警落在改动文件。

## 7. 判定与理由对应

| 理由 | 证据 |
| --- | --- |
| 修复解决真实竞态 | `negctrl-new-test-on-base.out`（base 失败）、`spec-new-test-pr.out`（PR 通过） |
| CI 绿，未阻碍 | `ci-checks.txt`、`ci-run-api.json`、run 46282937244 |
| 门禁在隔离区通过 | `typecheck.out`、`lint.out`、`build.out`、`lib-artifacts-diff.out`、`verify-lib.out`、`taskboard-spec.out` |
| 无合并冲突 | `merge-conflict-check.txt`、`merge-tree.out` |
| 回归：空锁永久卡死 | `probe-empty-lock-pr.out`（STALLED）对 `probe-empty-lock-base.out`（RECOVERED），代码定位 `src/taskboard/store.ts:559` |
| 回归：PID 复用误判 | `probe-reused-pid-pr.out`（STALLED），代码定位 `src/taskboard/store.ts:557`–`564` |
| 文档与代码不一致 | `src/taskboard/store.ts:45`–`47`、`docs/ARCHITECTURE.md:926`–`928`、`docs/knowledge/DECISIONS.md:2654` |

结论：**需改**。修 F1（兜底回收）+ F3（身份判定或硬上限）+ F2（同步文档与用例数）后可再评审；F4 建议同批补测。改动本身局限在 `clearAbandonedLock()` 与一条用例，返工面小。

## 8. 未执行项

- `npm test`（全量）本地 NOT_RUN：按仓库 `AGENTS.md` §12，块内只跑 typecheck + lint + 改动相关 spec；全量已由远端 CI Node 22/24 执行且 success。
- Node 22 / 24 本地矩阵 NOT_RUN：本机为 Node 26.8.1，远端 CI 已覆盖两档版本，本地未另装。
- 浏览器/GUI 层验证 NOT_RUN：本次改动在存储层，无 UI 面。
- 线上实例与 live `~/.dsh` 相关操作：按约束完全未执行（不重启、不改 profile、不连生产端口）。

## 9. 复现命令

```bash
cd /home/fish/projects_mine/dsh-grok-workflow
git clone https://github.com/free6589/dsh-grok-workflow.git .tmp/pr-review-51/clone
cd .tmp/pr-review-51/clone && git fetch origin pull/51/head:pr51 && git checkout pr51
npm ci
timeout 180 npm run typecheck
timeout 180 npm run lint
timeout 300 npm run build && timeout 60 git diff --exit-code -- lib/
timeout 120 npm run verify:lib
timeout 300 npx vitest run test/taskboard.spec.ts
timeout 120 gh pr checks 51
timeout 60 gh pr view 51 --json mergeable,mergeStateStatus
timeout 120 git merge-tree --write-tree --messages origin/main pr51
```

F1/F3 的实测脚本为临时探针（`probe-empty-lock.mjs`、`probe-reused-pid.mjs`，随 scratch 已删除），结论落在 `probe-empty-lock-pr.out`、`probe-empty-lock-base.out`、`probe-reused-pid-pr.out`；复跑只需：造一把指定内容的锁文件、把 mtime 拨到阈值之前、`openTaskboard(dir, {lockStaleMs: 50, lockTimeoutMs: 200})` 后 `create()`，观察是否抛 `io` 且锁文件仍在。

## 10. 边界

本次只做审查与判定：未合并、未发版、未 push、未做任何 git commit；未触碰线上实例、live `~/.dsh`、共享记忆文件（`docs/` 未改）与他人证据目录；scratch（`.tmp/pr-review-51/`）已清理，本目录之外无新增文件。
