# Release v0.13.71

日期: 2026-12-01（Asia/Singapore）
执行: 子代理 agent-45（deepseek-v4.1-flash），工作目录 /home/fish/projects_mine/dsh-grok-workflow

## 关键版本点
- 发版前 origin/main: a0714fb1（#79 合并提交）
- release commit: 59ac374f `release: v0.13.71 ...`
- annotated tag: `v0.13.71`（tag 对象 7a101a25，剥出 59ac374f）
- 远端 main: 59ac374f（`git ls-remote origin refs/heads/main`）
- Release workflow run: 46538311090 → success
- GitHub Release: https://github.com/free6589/dsh-grok-workflow/releases/tag/v0.13.71
  - 发布 2026-11-30T23:39:08Z，非 draft 非 prerelease
  - 资产 `dsh-grok-workflow-0.13.71.tgz` 1,147,033 字节

## 本版内容（16 个 PR）
- 本批合并（本次审合）：#71 #72 #74 #76 #78 #79
- 周期内已合：#66 #67 #68 #69 #70 #73 #75 #77 #80 #81

逐条说明见 `CHANGELOG.md` 的 `[0.13.71]` 段（中英双语）。

## 门禁
- 发版前本地 `npm run ci`：exit 0，134 文件 / 2315 用例全绿；typecheck 0；lint 0 errors（20 warnings）；`verify:lib` 通过（见 `ci-before-tag.txt`）。
- 每个 PR 的隔离区门禁与冲突解决见 `.rsi/evidence/pr-review-43/<PR>/`。
- 远端 CI（main push）：run 46538304162；Release（tag push）：run 46538311090 success。

## 版本号同步点
`package.json`、`package-lock.json`（2 处）、`README.md`、`README.zh-CN.md`、`docs/LOCAL-TESTING.md`（3 处）、`src/client/preamble.js`（PLUGIN_VERSION / UPDATE_LATEST），并由 nine-fragment 拼装重建 `src/client/index.js` 与 `lib/client.js`。

## 未做
- 未 force-push，未移动已发布 tag，未 publish 到 npm。
- 未执行 `dsh plugin add`（线上升级由主代理/lead 做）。
- 未做真实 DSH GUI E2E；判据为渲染/单元测试 + 远端 CI + Release 工作流的产物校验。
