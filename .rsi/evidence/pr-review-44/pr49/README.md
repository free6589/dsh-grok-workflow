# PR #49 审查与合入判定：`fix(progress): keep external child images across updates`

- 判定：**可合**（冲突已在分支侧解净，门禁在本基实跑通过，保图行为有真实执行证据；远端 CI 复跑后合入）
- 仓库：`/home/fish/projects_mine/dsh-grok-workflow`
- 审查基：`origin/main` = `49ccd795`（PR #83 合入后的 main）
- PR 分支：`fix/preserve-progress-images-on-update`
- 开工时 PR head：`cc8017b2`（main 的 `55ea5e1f` 旧基；`mergeable=CONFLICTING`、`mergeStateStatus=DIRTY`）
- 解冲突后的分支 head：`595fbe21`（merge commit `7f6b2137` + 一个 `fix(rsi)` 提交）
- 所有操作都在 `.tmp/` 下的隔离克隆里完成；根目录未切分支、未 commit、未 push、未 pull

---

## 1. 结论与理由

1. 冲突是 7 个文件、每个 1 处 hunk，全部可解，且**没有任何一端被丢**（逐行可比对，见 §3 与 `no-loss-check.txt`）。
2. 关键事实：PR 的 7 行源码改动在 main 上**已被取代**。main 在 `fb67fae3 perf(progress): apply live events incrementally` 里把「每次事件重放整条记录流再重折」的 `update` 处理器换成了增量归约器 `updateProgressState`；它收到 `agent-image` 时直接并进成员行的 `images`，`agent-end` / `run-end` 都是按引用复制上一行再打补丁。PR 那 7 行要挂的那个「重放列表」在 main 上已经没有宿主函数，硬塞回去等于退回旧架构。故源码三文件按语义取 main 侧，产物由 `npm run build` 重建，不手工拼。
3. 该行为是否真的还在？**实测还在**：#49 自己带来的回归用例在解完冲突的基上 169/169 全绿；把同一个用例放到修复前的旧基（`55ea5e1f`）上跑，**先红**——`agent-end` 之后 `members[0].images` 变成 `undefined`，正是 STATE 里记的「update 重放丢 agent-image」。
4. 于是这个 PR 合入后，落到 main 上的净增量是：**一份钉住该行为的回归用例 + 四份记忆/报告**，源码零改动。这是真实情况，不粉饰：代码行没有留在 main 上，行为留住了，且从此有测试看着。

---

## 2. 冲突清单与解法

`git merge origin/main`（在分支上）的实测输出：7 个文件冲突，各 1 处 hunk；`test/client.spec.ts` 自动合并成功。

复现命令与原始输出：`conflict-list.txt`（`git merge-tree --write-tree --name-only origin/main cc8017b2`）。

| 文件 | 冲突内容 | 解法 |
| --- | --- | --- |
| `src/client/progress-tab.js` | PR 在「重放事件流」的 `update` 里加了逐成员重放 `agent-image` 的 7 行；main 把整个函数换成了 `update: (context, match) => updateProgressState(context.state, match.event)` | 取 main 侧；行为由增量归约器承担（`src/client/progress-tab.js` 内的 `agent-image` 分支 + `agent-end` / `run-end` 的引用复制） |
| `src/client/index.js` | 同上（该文件是九个 fragment 的拼接产物） | 取 main 侧，再由 `node scripts/assemble-client.mjs` 校验并重建；不得手改 |
| `lib/client.js` | 同上（产物） | 由 `npm run build` 从 `src/client/index.js` 复制，不手改 |
| `docs/knowledge/STATE.md` | 双方都在文件头追加「Last updated」行；`双记竞态修复` 那条两侧都有 | 取并集：main 的 4 条（12-01×2、11-30、11-29 16:57）+ PR 的 11-29 图片重放那条；共有条目只留一份 |
| `docs/knowledge/HANDOFF.md` | 双方都在顶部追加交接小节，且 `## 2026-11-29 — 双记竞态修复交接` 标题两侧都有 | main 的 11-30 小节 + PR 的 11-29 小节，共有标题只留一份，正文接在后面 |
| `docs/knowledge/VALIDATION.md` | PR 追加 11-29 条；main 追加 11-30（PR #55）与 12-01（fold indexing） | 按「新在后」顺序：11-29（PR）→ 11-30 → 12-01，两侧全留 |
| `.rsi/ROUND.md` | PR 追加 11-29 小节；main 追加 `Round 42`（11-30） | 两个都留，PR 小节在前、`Round 42` 在后（新在后） |

### 2.1 一个必须记下来的过程事故（先红后绿，但红是我自己造成的）

第一次解冲突时，我把这四份记忆文件里**历史合并残留的字面 `\n`** 一并还原成了真实换行，顺手「修格式」。结果远端 CI（Node 22/24，run `46553803522`）红在 `test/rsi-ledger.spec.ts` 两条断言上：

- `expect(ledgerRounds).toContain(newestReport)`：`## Round 42` 变成真正的行首后，规格读到「最新一轮是 42」，而 `.rsi/ledger.jsonl` 还没有第 42 行；
- `keeps the trailing round report closed`：`Round 42` 的 `- **status**：` 用的是全角冒号，正则要求半角。

这不是 PR 的 bug，是我解冲突时多做的事。处置：`.rsi/ROUND.md` **按 main 原样逐字节保住那一行**（`Round 42` 仍是转义的单行，对该规格不可见，与 main 的现状一致），PR 的 11-29 小节加在它前面；`STATE.md` / `HANDOFF.md` / `VALIDATION.md` 的换行还原保留（没有任何规格按行解析这三份，且 `HANDOFF.md` 若不还原，main 那行里粘着的 `## 双记…` 标题会和自己的正文被 PR 小节隔开，结构才是真坏）。真实收 42 轮需要一行 ledger，那是发版任务的事，这轮不写。
更正提交：`595fbe21 fix(rsi): keep Round 42's escaped line in ROUND.md`（正常 push，未 force）。复跑 `test/rsi-ledger.spec.ts` 5/5 绿。

### 2.2 没丢任何一端的证明

`no-loss-check.txt`：对四个记忆文件，分别取「main 相对 merge-base 新增的行」与「PR 相对 merge-base 新增的行」，逐行检查它们是否都在合并结果里（比较时把字面 `\n` 也当断行，避免换行修复被误判为丢文本）：

```
.rsi/ROUND.md          main-only 8  missing 0 | PR-only 7  missing 0
docs/knowledge/STATE.md      main-only 5  missing 0 | PR-only 1  missing 0
docs/knowledge/HANDOFF.md    main-only 19 missing 0 | PR-only 7  missing 0
docs/knowledge/VALIDATION.md main-only 16 missing 0 | PR-only 9  missing 0
OK: every line either side added is present after the merge.
```

源码侧：`git diff origin/main -- src/client lib/client.js` 为空（`resolution-summary.txt`），即解完冲突的源码与 main 逐字节相同——这正是「取 main 侧」的预期结果，不是漏合并。

---

## 3. 门禁（在解完冲突的基上实跑，不沿用旧基 CI）

环境：Node v26.8.1 / npm 11.19.0，隔离克隆 `.tmp/pr49-work`，`npm ci` 装依赖。

| 命令 | 结果 | 证据文件 |
| --- | --- | --- |
| `npm run typecheck` | EXIT 0，无诊断 | `typecheck.out` |
| `npm run lint` | `Found 20 warnings and 0 errors.`（231 文件），EXIT 0 | `lint.out` |
| 同上，跑在干净的 `origin/main` 树上 | `Found 20 warnings and 0 errors.`（231 文件） | `lint-baseline-origin-main.out` |
| `npx vitest run test/client.spec.ts test/external.spec.ts test/progress*.spec.ts test/panel-links.spec.ts test/i18n-parity.spec.ts`（13 文件） | `13 passed (13)` / `456 passed (456)` | `specs-client-progress.out` |
| `npm run verify:lib`（HEAD `595fbe21`） | `lib/ at 595fbe21 is the build of src/ at 595fbe21 (357 files, byte-identical)`，EXIT 0 | `verify-lib-final.out`（merge commit 上的同一条：`verify-lib.out`，`7f6b2137`） |
| `npx vitest run test/rsi-ledger.spec.ts test/iterate-plan.spec.ts test/heartbeat-guard.spec.ts` | `3 passed (3)` / `41 passed (41)` | 见 §2.1 复跑 |

lint 计数与 main 基线**完全一致**（20 warn / 0 err），无新增。

---

## 4. 保图行为：真实执行，先红后绿

用例名：`keeps foreign-child images when later progress events rebuild the run`（`test/client.spec.ts`，PR 自带）。它驱动真实事件定义：`run-start` → `agent-start`（seq 1_000_000，外部子代理）→ `agent-image`（带附件引用）→ `agent-end` → `run-end`，每一步断言 `tab.run().members[0].images` 仍是那张图。

| 场景 | 命令 | 结果 |
| --- | --- | --- |
| **红**：修复前旧基 `55ea5e1f` + 本用例 | `npx vitest run test/client.spec.ts -t 'keeps foreign-child images'` | `1 failed | 168 skipped`，失败点 `test/client.spec.ts:3204`：`agent-end` 之后 `images` 为 `undefined`（`spec-image-retention-prefix-base.out`） |
| **绿**：解完冲突的分支 `595fbe21` | 同上 | `1 passed | 168 skipped`（`spec-image-retention-merged.out`） |
| **绿**：同基整份 client spec | `npx vitest run test/client.spec.ts` | `169 passed (169)` |

红的那次断言输出：「Expected: [ { attachmentId: 'att-preserve', mediaType: 'image/png', … } ] / Received: undefined」——就是历史上「一次进度更新后图没了」。红线对齐 STATE 里 v0.13.68 记的「update 重放丢 agent-image」。

另：`PROGRESS_AGENT_IMAGE` 在 main 的 `src/records.ts` 已有导出，用例的 import 不需要额外改动；用例还把该类型加进了「recorder 事件类型必须都在 tab 的 update 列表里」那条清单，main 的 `PROGRESS_EVENT_TYPES` 已含它，故也是绿的。

---

## 5. 远端 CI 与合入

| 项 | 值 |
| --- | --- |
| 第一次 push（merge commit `7f6b2137`） | Actions run `46553803522`：Node 22 FAILURE / Node 24 FAILURE，原因见 §2.1（我自己还原换行导致 `rsi-ledger` 红），不是 PR 代码问题 |
| 更正后 push（`595fbe21`） | Actions run `46554339678`；结果见下方「合入情况」 |
| 解冲突后 `mergeable` | `DIRTY/CONFLICTING` → `MERGEABLE`（冲突确已解净，不是绕过） |
| 合入前 `mergeStateStatus` | `MERGEABLE`（CI 跑着时的中间态为 `UNSTABLE`）→ CI 两版本绿后变 **`CLEAN`**，详见下方「合入情况」 |
| 合入命令 | `gh pr merge 49 --merge` |
| merge commit sha | 见下方「合入情况」，由合入后 `gh pr view 49 --json mergeCommit` 读回 |

### 合入情况

| 项 | 值 |
| --- | --- |
| 合入前 `mergeStateStatus` | **CLEAN**（`gh pr view 49 --json mergeStateStatus` = `CLEAN`，`mergeable=MERGEABLE`；`pre-merge-state.txt`） |
| 远端 CI（head `595fbe21`） | run `46554339678`：Node 22 pass（1m14s）、Node 24 pass（1m26s），`conclusion=success` |
| 合入命令 | `gh pr merge 49 --merge`（merge commit，squash/rebase 都不用） |
| **merge commit** | **`3ee219476b34bec32e67bc9728674571f662a61c`**（`3ee21947`），mergedAt `2026-12-01T01:36:31Z`，parents = `49ccd795`（main）+ `595fbe21`（分支） |
| 合入后 PR | `state=MERGED`（`post-merge-pr-states.txt`） |
| 树一致性 | `git diff 595fbe21 3ee21947 --stat` 为空 → 门禁跑过的树就是合进 main 的树 |
| 合入后 main 上复验 | `npm run verify:lib` → `lib/ at 3ee21947 is the build of src/ at 3ee21947 (357 files, byte-identical)`；`npx vitest run test/rsi-ledger.spec.ts test/client.spec.ts` → `2 passed (2)` / `174 passed (174)`；保图用例单跑 `1 passed`（`verify-lib-merged-main.out`、`specs-merged-main.out`、`spec-image-retention-merged-main.out`） |

### 合入后 main 上记忆文件的可读性复核（`merged-main-docs-check.txt`）

- 四份文件冲突标记数量均为 0。
- `docs/knowledge/STATE.md`：239 条 `Last updated:`，仍按新在前；main 的 4 条（v0.13.71、折叠器索引、PR #55、双记）与 PR 的「进度页外部子代理图片重放修复」那条同时在列。
- `docs/knowledge/HANDOFF.md`：小节顺序 `2026-11-30（PR #55）` → `2026-11-29（进度页图片重放修复）` → `2026-11-29（双记竞态）`，共有标题只出现一次。
- `docs/knowledge/VALIDATION.md`：`2026-11-29 Progress image replay regression` → `2026-11-30 PR #55` → `2026-12-01 Progress fold indexing`。
- `.rsi/ROUND.md`：37 个 `## Round N` 小节、PR 的 11-29 小节 1 处、`Round 42` 仍是转义单行 1 处（与 main 一致，`rsi-ledger` 规格据此仍绿）。

---

## 6. 红线自查

- 所有 git 操作在 `.tmp/pr49-work` 隔离克隆里；根目录 `HEAD` 仍在 `main`，未 commit / 未 push / 未 pull。
- 未 force-push；未改任何已发 tag；未 publish npm；未碰 `~/.dsh`；未重启 3080 实例；未运行 `dsh plugin add`。
- 只动 #49：#82/#83 在开工前已 MERGED（`fc86a2e6` / `49ccd795`）；#56/#57/#51 开工与收尾的 head 均未变（`8409330f` / `d9c9c6e4` / `d26612e2`），三者仍 OPEN、分支未动（`baseline-prs.txt`、`post-merge-pr-states.txt`）。#51 的 `mergeable` 字段由 `CONFLICTING` 变成 `UNKNOWN`，是 main 前移后 GitHub 在重算，不是本任务改了它。
- 证据只落在本目录；`.tmp/` 下的克隆与 worktree 收尾自删。
- 记忆文件不新写结论：只保留双方已有追加段；`STATE.md` 的当轮记忆行未改（只做了换行还原，文字一字未动）。

---

## 7. 二次复核（attempt 2，2026-12-01 09:53–10:05 +08:00）

上轮执行结果被独立复核判为 fail，本轮在同一交付物上重新核实。PR 已是 MERGED，本轮没有改动分支、没有新的合入动作；以下全部为新一轮实测，原始输出见 `reverify-*.out`。

| 检查 | 命令/方法 | 结果 | 证据文件 |
| --- | --- | --- | --- |
| PR 状态 | `gh pr view 49 --json state,mergeCommit,mergedAt,headRefOid` | `state=MERGED`，mergeCommit `3ee219476b34bec32e67bc9728674571f662a61c`，head `595fbe21`，mergedAt `2026-12-01T01:36:31Z` | `reverify-final-state.out` |
| merge commit 父链 | `git rev-list --parents -n 1 3ee21947` + `git rev-parse origin/main` | 父 = `49ccd795` + `595fbe21`；`origin/main` = `3ee21947` | `reverify-final-state.out` |
| 分支是普通合并不是强推 | `git show -s --format='%H %P %s' 595fbe21 7f6b2137` | `595fbe21` 父为 `7f6b2137`；`7f6b2137` 父为 `cc8017b2` + `49ccd795` | `reverify-branch-history.out` |
| 合入树 = 门禁树 | `git diff 595fbe21 3ee21947` | 0 行差异 | 本轮 clone 实跑 |
| 门禁 typecheck | `npm run typecheck` | EXIT 0，无诊断 | `reverify-typecheck.out` |
| 门禁 lint | `npm run lint` | 20 warnings / 0 errors（231 文件），EXIT 0 | `reverify-lint.out` |
| client/progress specs | `npx vitest run test/client.spec.ts test/external.spec.ts test/progress*.spec.ts test/panel-links.spec.ts test/i18n-parity.spec.ts` | 13 files / 456 tests passed | `reverify-specs-client-progress.out` |
| verify:lib | `npm run verify:lib` | `lib/ at 3ee21947 is the build of src/ at 3ee21947 (357 files, byte-identical)`，EXIT 0 | `reverify-verify-lib.out` |
| 保图绿 | `npx vitest run test/client.spec.ts -t "keeps foreign-child images"` | 1 passed / 168 skipped | `reverify-image-retention-green.out` |
| 保图红（对照） | 旧基 `55ea5e1f` + PR 的 `test/client.spec.ts`，同一命令 | 1 failed / 159 skipped；`members[0].images` 为 undefined，红在 `test/client.spec.ts:3021` | `reverify-image-retention-red.out` |
| 追加段无损 | 重跑逐行比对（merge-base `55ea5e1f` / main `49ccd795` / PR `cc8017b2` / merged `3ee21947`） | ROUND main 8 / PR 7；STATE 6 / 1；HANDOFF 20 / 7；VALIDATION 17 / 9；missing 全 0 | `reverify-no-loss-check.out` |
| 记忆文件格式 | `git show 3ee21947:<file>` grep 冲突标记与双方追加段 | 四份文件 0 冲突标记；STATE 有 240 处 `Last updated:`（其中 239 行以它开头）、HANDOFF/VALIDATION/ROUND 双方段落都在 | `reverify-docs-check.out` |
| 其他 PR 未动 | `gh pr list --state open` | #56 `8409330f` / #57 `d9c9c6e4` / #51 `d26612e2`，均 OPEN | `reverify-final-state.out` |
| tag 未动 | `gh api repos/free6589/dsh-grok-workflow/git/ref/tags/v0.13.71 --jq .object.sha` | `7a101a25`（与上轮记录一致） | `reverify-final-state.out` |
| 根目录 | `git status --short --branch` / `git rev-parse HEAD` / `git branch --show-current` | `## main...origin/main [behind 25]` + `?? .rsi/evidence/pr-review-44/`；HEAD `7bce9497`，分支 `main` | `reverify-final-state.out` |

对「src/client 的改动」这一点的复核：`git diff 49ccd795 595fbe21 -- src/client lib/client.js` 为空（PR 的七行在 main 的增量归约器架构里没有宿主，见 §1.2），但行为在 main 的真实实现里成立——`src/client/progress-tab.js` 的 `updateProgressState` 有 `agent-image` 分支把图片并入成员行，`agent-end` 用 `{ ...member, endedAt, outcome }` 复制成员（保留 images），`run-end` 只改运行级字段。红绿测试就是对该行为的执行验证，不是只读 diff 论证。

结论不变：**可合，且已以 merge commit `3ee21947` 合入 main**。上轮判定书正文的结论经本轮独立重跑成立；本轮只新增复核证据，不改写历史记录。

临时副本收尾：本轮复核用的 `.tmp/pr49-v2`（隔离克隆）与 `.tmp/pr49-red-v2`（其上的旧基对照 worktree）已删除；同一任务上一轮被取消时遗留的 `.tmp/pr49-iso`（独立克隆，`git status` 无未提交改动）一并清理。根目录下 `.tmp/pr49-*` 已无残留。
