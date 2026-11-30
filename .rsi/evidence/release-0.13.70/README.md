# v0.13.70 发版记录（release）

目标：在 PR 合并后 main 上发版 0.13.70，走完整发版与收尾链。

## 结论

v0.13.70 已发布：版本全升、tag+push+远端 Release 成功、已合并 8 分支已删、
STATE 记忆行已落、树干净全 push。**唯一未完成项**：线上 profile 钉版被本会话
沙箱挡下（EROFS，`~/.dsh` 对子代理只读），profile 未改，需主代理或有 `~/.dsh`
写权限者补钉 `#v0.13.70` 并读回。

## 时间线（2026-12-01 +08:00）

| 步骤 | 结果 |
|---|---|
| 合并后 main 拉到 origin/main | `6a1b14f1`（8 个 PR 合入后） |
| `npm ci` 安装依赖（`--cache .tmp/npm-cache`） | exit 0（95M node_modules） |
| 基线 `npm run ci`（发版前，未改树） | `CI_EXIT=0`，134 文件 / 2298 测试 |
| CHANGELOG `[0.13.70] - 2026-12-01` 段 | 8 条中英双语修复条目（PR #50/#58/#59/#60/#61/#62/#63/#65） |
| 六处升版本 | package.json、package-lock（2 处）、README、README.zh-CN、docs/LOCAL-TESTING、src/client/preamble.js |
| 重建产物 | `npm run build` exit 0（index.js 479845B、lib/client.js 488449B；assemble 校验 byte-identical） |
| 发版提交 | `820229da` release: v0.13.70（9 文件 +88/−22） |
| 复验 `npm run ci`（发版提交上） | `CI_EXIT=0`，134 文件 / 2298 测试（97.16s） |
| `verify:lib` | `lib/ at 820229da is the build of src/ at 820229da (357 files, byte-identical)` |
| annotated tag | `v0.13.70` → tag obj `f3ed3037`，peel `820229da`，tag 内 package.json=0.13.70 |
| push main | `6a1b14f1..820229da main -> main` |
| push tag | `[new tag] v0.13.70 -> v0.13.70` |
| 远端 Release run | `46462910844`：status=completed conclusion=success；job `Validate and publish v0.13.70: success` |
| `gh release view v0.13.70` | 非 draft、非 prerelease，publishedAt `2026-11-30T16:33:22Z`，资产 1 个 `dsh-grok-workflow-0.13.70.tgz`（1139416 B） |
| 删已合并分支 | 8 个全部 `[deleted]`（见 live/state 下），每个分支 tip 均为 origin/main 祖先（merge-base --is-ancestor 确认） |
| 线上钉版 | **BLOCKED**：`dsh plugin --profile web add github:free6589/dsh-grok-workflow#v0.13.70` → `EROFS: read-only file system, open '/home/fish/.dsh/profiles/web/package.json.lock'`（沙箱只读）。profile 未改，仍钉 `#v0.13.69`，读回 0.13.69 |
| STATE 记忆行 | 已追加（docs/knowledge/STATE.md 末行） |
| 提交+push | `docs(evidence): v0.13.70 release records + memory`（证据 + STATE）已推 origin/main |

## 六处升版本明细

| 文件 | 0.13.69 → 0.13.70 |
|---|---|
| `package.json` | `"version": "0.13.70"` |
| `package-lock.json` | 根 `version` 与 `packages[""].version` 均 `0.13.70`（2 处） |
| `README.md` | 安装示例 3 处 `#v0.13.70`、正文版本 `0.13.70`、已发布清单追加 `v0.13.70` |
| `README.zh-CN.md` | 同上（中文标点，清单追加 `v0.13.70`） |
| `docs/LOCAL-TESTING.md` | 3 处 tgz 名 `dsh-grok-workflow-0.13.70.tgz` |
| `src/client/preamble.js` | `PLUGIN_VERSION`/`UPDATE_LATEST` = `'0.13.70'`（build 同步 index.js + lib/client.js） |

## 已合并分支（已删，每条 tip 均为 origin/main 祖先）

| PR | 分支 | 删除 |
|---|---|---|
| #50 | fix/render-background-run-admission | `[deleted]` |
| #58 | fix/checkpoint-status-scan | `[deleted]` |
| #59 | fix/update-refuse-unreadable-installed | `[deleted]` |
| #60 | fix/honor-long-run-deadlines | `[deleted]` |
| #61 | fix/resume-canonical-json-undefined | `[deleted]` |
| #62 | fix/external-buffer-engine-spawn-race | `[deleted]` |
| #63 | fix/taskboard-lock-owner-liveness | `[deleted]` |
| #65 | fix/loop-listener-lifecycle | `[deleted]` |

open PR #51/#56/#57/#64 保持 OPEN，分支未动。

## 红线

未 force-push、未挪已发 tag、未动 open PR 分支、未改 profile 其他行（钉版失败前
未发生任何写）、未写密钥。`dsh plugin add` 失败发生在原子写锁文件上（EROFS），
profile 未被修改，无回滚需求。

## 尝试 2（2026-12-01 +08:00）

复核确认：tag v0.13.70 annotated（f3ed3037 → 820229da）在 origin/main；远端
Release run 46462910844 conclusion=success；gh release view 非 draft/非 prerelease、
资产 1 个 tgz；8 个已合并分支全删（open PR #51/#56/#57/#64 未动）；CHANGELOG
`[0.13.70]` 段 8 条中英双语；六处版本 0.13.70（package.json、preamble.js
PLUGIN_VERSION/UPDATE_LATEST、README、README.zh-CN、LOCAL-TESTING、package-lock 2 处）。

本尝试将前批任务遗留的未跟踪证据 `.rsi/evidence/pr-review-40/`（45 文件，判定书/门禁/CI
记录）提交为 `docs(evidence): pr-batch verdicts + gates`（0591d299）并推 origin/main，
树现干净（HEAD=origin/main=0591d299，git status 无未跟踪/未提交残留）。

**仍为唯一未完成项**：线上 profile 钉版。`/home/fish/.dsh` 对本子代理沙箱只读
（`test -w /home/fish/.dsh/profiles/web/package.json.lock` → 非可写），`dsh plugin
--profile web add github:free6589/dsh-grok-workflow#v0.13.70` 不可在本会话执行（不重试
被拒操作）。profile 未改，仍钉 `#v0.13.69`，读回 0.13.69。需主代理或有 `~/.dsh` 写
权限的会话补钉并读回 0.13.70；写前失败，无回滚需求。
