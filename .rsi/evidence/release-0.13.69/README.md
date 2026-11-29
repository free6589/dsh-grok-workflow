# v0.13.69 发布准备记录

日期：2026-11-30（+08:00）。仓库：`/home/fish/projects_mine/dsh-grok-workflow`。
本目录只放证据，未进入发布提交。

## 1. 开工基线

- 现场 SHA：`ea168fca05e232913df0c0edf5ce4e1b57285de3`（`git rev-parse HEAD origin/main` 同值，本地 main 与 origin/main 一致）。
- 工作树：无已跟踪文件改动；只有本目录的既有证据日志（`merge-55.txt`、`merge-log.md`、`pr55-*.txt`、`reflog-baseline.txt`、`state-attempt2.txt`、`pr55-resolve/`）。
- PR 状态（`gh pr view <n> --json state,title`）：
  - #52 MERGED「preserve active foreign-child rows at capacity」
  - #53 MERGED「bound retained previews across sessions」
  - #54 MERGED「refuse repeat block on already-blocked tasks」
  - #55 MERGED「retain live parent run state under cache pressure」（mergedAt 2026-11-29T19:51:06Z）
  - #51 OPEN、#56 OPEN、#57 OPEN → 本版不写、未触碰

### 基线门禁（第一次尝试作废）

`gate-baseline-ea168fc….attempt1-contaminated.out`：在主工作树直接跑 `npm run ci`，运行期间（03:58–04:00）
我同时改了版本面，构建产物与 `package.json` 不一致，`test/update-entry.spec.ts:72`
（`expected '0.13.68' to be '0.13.69'`）失败，`CI_EXIT=1`。该日志是**污染样本**，不作为基线。

### 基线门禁（正式）

`gate-baseline-ea168fca05e232913df0c0edf5ce4e1b57285de3.out`

- 做法：`git worktree add --detach .tmp/baseline-ea168fc ea168fc`，`node_modules` 软链主树，在隔离工作树里跑
  `npm run ci`，不碰主工作树。
- 结果：typecheck 0 诊断、lint `Found 16 warnings and 0 errors`、verify:lib 通过、
  `Test Files 131 passed (131)` / `Tests 2286 passed (2286)`，`CI_EXIT=0`。
- 跑完后 `git worktree remove --force` 清理，主树状态不变。

## 2. 版本面（六处 + 产物）

| 位置 | 改后 |
| --- | --- |
| `package.json` | `"version": "0.13.69"` |
| `package-lock.json` | 根 `version` 与 `packages[""].version` 均 `0.13.69` |
| `README.md` | 安装示例 3 处 `#v0.13.69`、正文版本 `0.13.69`、已发布清单追加 `v0.13.69` |
| `README.zh-CN.md` | 同上（中文标点，清单追加 `v0.13.69`） |
| `docs/LOCAL-TESTING.md` | 3 处 tgz 名 `dsh-grok-workflow-0.13.69.tgz` |
| `src/client/preamble.js` | `PLUGIN_VERSION`/`UPDATE_LATEST` = `'0.13.69'` |

已发布 tag 清单按现有写法只在末尾追加，未补历史缺项（`v0.13.67` 仍保持 0.13.68 发布时的样子，不补）。

### 产物重建

`npm run build` 第一步 `scripts/assemble-client.mjs` 只在片段拼接与 `src/client/index.js` 逐字节一致时才写盘。
只改 `src/client/preamble.js` 会让它拒绝（`client fragments do not reassemble … refusing to write`）。
故按 0.13.68 的做法，把同样的两行版本改动同步进 `src/client/index.js`（第 213–214 行），再跑
`npm run build`：`tsc -p tsconfig.build.json` → `client bundle assembled: 479845 bytes` →
`client bundle: 488449 bytes → lib/client.js`，退出码 0。

## 3. 发布提交

- SHA：`e5fdb2444b5589a2026a050fc116aab047b36132`
- 标题：`release: v0.13.69 满员不挤在跑的子代理+块预览有界+卡住不重派+活跃父运行保活`
- 只含 9 个文件（`git show --stat HEAD`）：CHANGELOG.md、README.md、README.zh-CN.md、
  docs/LOCAL-TESTING.md、lib/client.js、package-lock.json、package.json、src/client/index.js、
  src/client/preamble.js —— 与 0.13.68 的 fbb4df0 同形。
- 按名暂存，未用 `git add -A`；证据日志未进提交。

## 4. CHANGELOG

`## [0.13.69] - 2026-11-30`（提交日 2026-11-30 +08:00），段内 32 行，四条中英双语修复条目：

1. #52：外部子代理满员时，正在跑的那行不再被挤掉（只让已收工/已结束的行让位）。
2. #53：块预览有了跨会话总量上限（全机 256 条，过期预览仍保留到让位那一刻）。
3. #54：已判 blocked 的任务拒绝重复派发，提示先 reassign 回 pending。
4. #55：缓存吃紧时钉住还有活跑着的会话状态，晚到的外部子代理仍归到父运行下。

`[Unreleased]` 原先遗留的「旧读新跳过 progress.flow.visit」条目已并入本段（该内容 0.13.66–0.13.68 各段均带），
`[Unreleased]` 现为空段，无残留。段内没有 #51/#56/#57 的任何条目。

## 5. 发布提交上的门禁

`gate-release-e5fdb2444b5589a2026a050fc116aab047b36132.out`

- `npm run ci`（typecheck → lint → verify:lib → test）退出码 0。
- lint `Found 16 warnings and 0 errors`；verify:lib 通过（脚本把 HEAD 导出到临时目录构建再比对，不碰工作树）。
- `Test Files 131 passed (131)` / `Tests 2286 passed (2286)`，用时 167.58s。
- 产物一致：门禁里的构建不改动提交内容，`git diff --exit-code HEAD -- lib/ src/client/index.js` 退出码 0。

## 6. 事后状态

- `git status --short`：只剩 `.rsi/evidence/release-0.13.69/` 下 4 个未跟踪日志（3 个门禁日志 + `merge-55.txt`）。
- `git tag --points-at HEAD`：空 —— 未打 tag。
- `## main...origin/main [ahead 1]` —— 未 push、未 publish、未 force。
- #51/#56/#57 分支与状态未改动。
