# 子会话工作流开关报英文原串：修复与证据（`fix/soak-subsession-toggle`）

基线：`origin/main` = `a168e3c0`。分支自它长出；worktree `.tmp/wt-soak-sub`。
只改 `.tmp`；未碰 live `~/.dsh`、未重启、未升级线上。

## 现象（真机，agent-24/25 已确认）

点进子会话后，底部工作流开关红字原文：

```
模式服务没有回应：no live session <会话号>
```

前半是插件的模板（`mode.switch.failed`），后半是宿主侧的英文诊断原串。

## 定位（读代码得到的调用链）

1. 子会话由进度页/任务面板的「打开子会话」进入：`workspace.openSession({ parentSessionId, childSessionId, mode })`。
2. 打开后的会话本身不在 `sessions` 活存储里（子会话随 run 结束离开存储；从历史重开的会话从未进入存储）。
   证据：`node_modules/@deepseek-ai/dsh-session/lib/index.js` 的 `SessionStore.get(id)` 只查活条目。
3. 开关挂载时读一次状态：`readMode(sessionId)` → `POST /grok-workflow/mode {action:'status', sessionId}`。
4. 路由 `handleModeRoute` 用 `sessions.get(sessionId)` 取活会话；取不到就
   `throw new ModeError('mode/session', 'no live session ' + sessionId)`，HTTP 404。
5. 浏览器 `parseModePayload` 原样保留 `code`/`error`；`modeFailureText(t, error)` 把它塞进
   `t('mode.switch.failed', {message})`，于是英文原串落进中文句子。

## 修法（最小面）

- 路由：错误码 `mode/session` → `mode/not-live`（仍是 404），payload 文案改成一句可读的说明，
  会话号只写进宿主日志（`logger.warn`），不再进入浏览器要打印的字符串。
- 客户端：`state` 多带一个 `code`，`modeFailureText(t, code, error)` 按码选文案；
  `mode/not-live` 与 `mode/unavailable` 各有中英各一句，其余码仍带宿主原话（那是真故障的唯一线索）。
- 同一函数里还有一条同类的英文外泄：信任栅栏的 403 只说明「请求没带已登录用户」，它的原话也是英文。
  该分支的码归为自己的 `mode/user-only`（客户端判定），文案同样换成人话，其余码照旧带宿主原话。
- 文案（`src/client/i18n.js`，中英成对）：
  - `mode.switch.notLive` / 「这个会话没在运行，开关读不到；开关只在会话进行时能用。」
  - `mode.switch.unavailable` / 「这台服务没有会话列表，开关在这里用不了。」
  - `mode.switch.userOnly` / 「这个请求没带上已登录的用户，服务拒绝了它，所以在这里读不到开关。」

## 证据

| state | command | result |
| --- | --- | --- |
| 先红 | `npx vitest run test/mode-surface.spec.ts test/client.spec.ts`（撤掉 src/lib 修复、保留新用例） | `3 failed`：`mode/not-live` 未出现、`mode.switch.unavailable` 为 undefined、真机路径那行读作 `模式服务没有回应：this session is not live …` `CONFIRMED`（`specs-red-before-fix.txt`） |
| 后绿 | 同上，修复在位 | `2 files / 197 passed` `CONFIRMED`（`specs-green-after-fix.txt`） |
| 全量 | `npx vitest run`（隔离 worktree 全套） | `135 files / 2376 passed`，exit 0，96.50 s `CONFIRMED` |
| 真机路径 | `test/client.spec.ts` 新增用例：真 `node:http` 服务 + 真 `handleModeRoute` + 会话存储取不到该 id | 备注逐字等于 `zhDict['mode.switch.notLive']`，无 `[A-Za-z]{3,}`、无会话号 `CONFIRMED` |
| 类型 | `npx tsc -p tsconfig.json --noEmit` | 退出 0，无输出 `CONFIRMED`（`typecheck.txt`） |
| Lint | `npx oxlint src test --ignore-pattern 'src/client/*.js'` | `0 warnings / 0 errors`，232 文件 96 规则 `CONFIRMED`（`lint.txt`） |
| 产物 | `npm run build` | `lib/client.js` 与 `src/client/index.js` 同步重建 `CONFIRMED` |
| 全量 | `npm run ci` | 按 AGENTS.md §12 不在块内跑，留给推送后的远端 CI（Node 22 + 24）`NOT_RUN` |
| 真机 soak | 隔离档案真机点进子会话 | `NOT_RUN`：本轮交付为错误码与文案面，路由/装配未动；真机原句已由 agent-24/25 取得 |

## 未做

- 未碰 `src/report.ts`、`src/report-audit.ts`、`src/client/progress-tab.js`、`DESIGN-progress-tab.md`、
  `src/command.ts`、`src/house-rules.ts`、`src/client/task-panel.js`、`docs/knowledge/STATE.md`、`HANDOFF.md`、`main`、其他 PR 分支。
- 未改 `progress-tab.js`（进度页本身中文无英文，按要求不动）。

## 远端

- 分支 `fix/soak-subsession-toggle`，work commit `24c0d695`，PR #101（`Refs #86`）。
- CI run `46926837951`：`Node 22` pass（1m24s）、`Node 24` pass（1m40s），conclusion `success`。
- 排入队列比推送晚约 9 分钟；早于它的 `gh pr checks` 查询返回 "no checks reported"。
