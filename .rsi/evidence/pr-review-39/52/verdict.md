合

# PR #52 判定书（第二轮复核，2026-11-30T00:54–01:01 +08:00）

| 项 | 值 |
| --- | --- |
| 判定 | **合**（可合流） |
| 对象 | GitHub PR #52 `fix(progress): preserve active foreign-child rows at capacity` |
| 链接 | <https://github.com/free6589/dsh-grok-workflow/pull/52> |
| 分支 | `fix/external-child-capacity-eviction` → `main` |
| head | `ccabe66acc9b6cf14049d2945793d1701135c478`（本次实测 `git rev-parse refs/pr-review/52` 一致） |
| 基线 / `origin/main` | `55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e` |
| 规模 | 5 文件，+127 / −6（1 源码、1 测试、3 构建产物） |
| 审查者 | agent-107（只审不合：未 merge、未 push、未 commit、未建分支、未改产品代码） |

## 1. 判定理由（每条回指同目录内真实存在的文件）

1. **CI 在当前 head 上全绿**。2026-11-30T00:54:24 与 00:54:39 两次查询，`Node 22`（job 141411850075）与 `Node 24`（job 141411849898）均为 `SUCCESS`/`pass`，run 46283844028；`gh api …/actions/runs/46283844028` 于 00:58:17 核对返回 `head_sha: ccabe66a…`、`conclusion: success`、`event: pull_request`，与 PR 当前 `headRefOid` 完全一致，因此这不是旧提交的遗留绿灯。同时 `mergeable: MERGEABLE`、`mergeStateStatus: CLEAN`。→ `ci-status.md` §2–§4（原始输出 `logs/gh-pr-checks-005439.txt`）
2. **隔离区四条门禁全部通过**。在 `/tmp/pr52-rev-B2Af`（`git worktree add --detach … ccabe66a`，`node_modules` 软链主树；`package*.json`/`tsconfig.json` 与基线零差异故免 `npm ci`）内实测：`npx tsc -p tsconfig.json --noEmit` 退出 0 零诊断；`npm run lint` 退出 0、`16 warnings and 0 errors`；`npx vitest run test/external.spec.ts` 退出 0、`19 passed (19)`；`npm run verify:lib` 退出 0、`357 files, byte-identical`。另在基线 `55ea5e1` 跑同一条 lint 得 `16 warnings and 0 errors`，与本 PR 相同 ⇒ 新增 warning 为 0。→ `gate.md` §1–§4（`logs/gate-typecheck-005841.txt`、`logs/gate-lint-005528.txt`、`logs/gate-spec-005545.txt`、`logs/gate-verify-lib-005557.txt`、`logs/baseline-lint-005632.txt`）
3. **新用例确实锁住「活跃外部子行不被容量淘汰」这一行为**。把 PR 的 `test/external.spec.ts`（sha256 `30fda6ba…`，仅多出新增 30 行）覆盖到基线 `55ea5e1` 的独立 worktree `/tmp/pr52-base-4kBT` 跑同一命令，结果 `1 failed | 18 passed (19)`、退出码 1，失败断言为 `expected [ { …(2) }, { …(2) } ] to have a length of 1 but got 2`——基线在触顶时删掉仍在飞的 `child-active-first`，其 `turn/end` 到来后又补出**第二条** `PROGRESS_AGENT_START`。同一文件在 PR head 上 19 条全过。缺陷可复现、修复有效、用例非空转。→ `gate.md` §5（`logs/neg-control-spec-on-base-005622.txt`）
4. **与主线零冲突**。`git merge-base origin/main ccabe66a…` = `55ea5e1…`（即 `origin/main` 本身，分支未落后主线）；`git merge-tree --write-tree origin/main ccabe66a…` 退出码 0，stdout 仅合并树 id `984f72d4…`，stderr 空，无 `Conflicted file info`、无冲突路径。→ `conflict-check.md` §1–§2
5. **源码改动是收敛的，五条审查要点逐条成立**。`children` 的插入点唯一（`:531`，必经 `reserveChildSlot`），容量不变式 `size <= EXTERNAL_CHILD_LIMIT`（32）在「未满 / 满且有可退役行 / 满且全在飞」三种情形下均保持；`childCanBeRetired` 只放行 `closed` 或「已 settle 的加入式行」，在飞行三条都不满足故不会被退役；`retiredChildren` 上限 `32*8=256`、FIFO 淘汰（与既有 `claimedOrder` 同款）⇒ 有界；满槽时 `warnOnce` 至少告警一次且不删任何在飞行，被拒的子行后续事件仍会重试准入（负控第 4 步已验证恢复）⇒ 不是静默丢弃；`observe` 在 `openChild` 之前按 `retiredChildren` 早退，杜绝「退役 → 迟到事件 → 复活」。→ `diff-review.md` §1、§4（残留风险 R2/R3/R4/R6 见 §5，均为有界取舍）
6. **提交的构建产物与源码同批一致**。`verify:lib` 判定 `lib/ at ccabe66 is the build of src/ at ccabe66 (357 files, byte-identical)`；抽查 `lib/external.js` 含 `reserveChildSlot`/`childCanBeRetired`/`rememberRetiredChild` 共 7 处与新告警文案（`:444`），`lib/external.d.ts` 未变与「无公开 API 变化」相符。→ `diff-review.md` §3、`gate.md` §4

## 2. 改动摘要

`src/external.ts` 新增 `childCanBeRetired`（:320）、`retiredChildren`/`retiredChildOrder`（:340–341）、`rememberRetiredChild`（:388）、`reserveChildSlot`（:403）；`openChild` 先申请槽位、失败则 `warnOnce` 并返回 `undefined`（:497–501）；入表由 `rememberBounded`（到上限即删最旧，不管是否在飞）改为 `children.set`（:531）；`observe` 对已退役 id 早退（:594）；`disposed` 删除后登记退役（:625–626）；`dispose()` 清理退役集合（:656–657）。`test/external.spec.ts` 新增 1 个容量用例（:266–293）。其余 3 个文件是同步的 `lib/` 产物。

## 3. 与上一轮「合」的对照（本次是否改判）

**不改判：结论仍为「合」，且八项证据全部由本次重跑重新取得。**

| 上一轮论断 | 本次独立实测 | 是否一致 |
| --- | --- | --- |
| CI 双 Node 通过（run 46283844028） | 00:54 查询同样两检查 `pass`，并用 `gh api` 核对 run 的 `head_sha` = `ccabe66a` | 一致 |
| typecheck 退出 0 | 00:58:41 重跑，`TSC_EXIT=0`，零诊断 | 一致 |
| lint 16 warnings / 0 errors，与基线一致 | 00:55:28 得 16/0；00:56:32 基线同得 16/0 | 一致（且本次补上了基线对照的原始日志） |
| `test/external.spec.ts` 19 passed | 00:55:45 得 `19 passed (19)` | 一致 |
| 负控在 55ea5e1 上 1 failed / 18 passed | 00:56:22 得 `1 failed | 18 passed (19)`，退出码 1 | 一致 |
| merge-tree 无冲突 | 00:56:33 退出码 0，树 `984f72d4…`，stderr 空 | 一致 |
| verify:lib 357 文件逐字节一致 | 00:55:57 得 `357 files, byte-identical` | 一致 |

上一轮的原始日志未被当作本次证据：它们已移入 `logs/prev-round-0045/`，本目录所有结论只引用带 00:54 之后 banner 的 `logs/*` 文件。→ `README.md` §2

## 4. 边界、合规与收尾（如实记录，含一处与任务书文字不符的事实）

- **只审不合**：未执行 `git merge`、`git push`、`git commit`、`gh pr merge`，未在 PR 上留言，未改动任何远端状态。
- **未改产品代码**：`src/`、`lib/`、`test/`、`package*.json` 零改动（`git status --short -- src lib test package.json package-lock.json` 行数为 0）。本次写入仅限 `.rsi/evidence/pr-review-39/52/`。
- **主树 HEAD 与任务书文字不符**：任务书写「主树 `git rev-parse HEAD` 仍为 `55ea5e1`」，但**本会话开始时主树已是 `1cc27b1`**（`1cc27b12dcf25aabd427e5b113fdb02686216aab`）。该提交由另一会话于 2026-11-30T00:50:44 产生（`git show --stat` 显示仅 `.rsi/evidence/pending-requirements-2026-11-29.md`，+4 行，作者 fish），**不是本任务所为**，也未推送：`origin/main` 仍为 `55ea5e1`，且 `55ea5e1` 是 HEAD 的祖先、二者之差只有那 1 个 docs 文件。故「主树未改产品代码」成立，「HEAD 仍为 55ea5e1」不成立，原因在任务开始前已存在，非本次审查引入。
- **未建分支**：`git branch -a` 无本次新建分支（出现的 `remotes/origin/pr-52` 是远端既有分支）；按规程执行 `git fetch origin pull/52/head:refs/pr-review/52`，只写 `refs/pr-review/52` 这一抓取用 ref，未建本地分支。
- **隔离区已清理**：`git worktree remove --force /tmp/pr52-rev-B2Af` 与 `/tmp/pr52-base-4kBT` 均退出 0，两目录已不存在（`ls -d /tmp/pr52*` → No such file or directory）；`git worktree list` 之后已无任何 `/tmp/pr52-*` 条目，仅剩他人的 `.agents/worktrees/fix-resume-reuse`、`.tmp/wt-c1-28` 与并行审查 #51 的 `/tmp/pr51-*`（均未触碰、未删除）。→ `logs/cleanup-010057.txt`
- **未碰 live 环境**：未重启任何服务、未读写 `~/.dsh`、未安装依赖到主树。
- **无凭据**：未读取、打印或落盘任何密钥/令牌/凭据。
- **未扩大范围**：未审查、未判定 #55 等其他 PR（#55 也改 `src/external.ts`，仅作背景，不产出判定）。

## 5. 证据索引

| 文件 | 内容 |
| --- | --- |
| `README.md` | 目录索引、本轮方法、与上一轮差异 |
| `diff-review.md` | `src/external.ts` / `test/external.spec.ts` 逐段审读、`lib/` 同步核对、五条要点回答、残留风险 |
| `ci-status.md` | 三次查询时刻、headRefOid、双 Node conclusion、run/job 标识、run head_sha 核对 |
| `gate.md` | 四条门禁命令/退出码/输出尾部、基线 lint 对照、负控、未执行项 |
| `conflict-check.md` | merge-base、`merge-tree --write-tree` 退出码与输出、冲突结论 |
| `verdict.md` | 本判定书 |
| `pr52.diff` | 本轮抓取的完整 diff（292 行，5 个 `diff --git`） |
| `logs/` | 本轮全部原始输出；`logs/prev-round-0045/` 为上一轮旧日志（不作本次依据） |

## 6. 一句话结论

**可以合。** 本次把上一轮的七条论断全部重跑了一遍：CI 绿灯核对到了 run 的 `head_sha` 就是当前 head，四条门禁在隔离区全部退出 0，新用例在基线源码上必失败（1 failed / 18 passed）、在修复后 19 条全过，`merge-tree` 零冲突，`lib/` 357 文件与源码逐字节一致，改动让容量淘汰只作用于已结束的行、退役记忆有界、满槽只告警一次且不破坏在飞行。残留风险只剩「容量持续打满时新子行要等槽位释放才建行」这一类有界取舍（`diff-review.md` §5），不构成退回理由。
