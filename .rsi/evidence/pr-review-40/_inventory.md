# 开放 PR 全量清单与 CI 基线

- 仓库: `free6589/dsh-grok-workflow`
- 生成时间 (UTC): 2026-11-30T14:30:24Z
- 基线: v0.13.69 = `d42a9ece9949`
- 状态过滤: `open` (含 DRAFT)
- 开放 PR 总数: **13**

## 汇总

| # | 标题 | 作者 | DRAFT | mergeable | 基线 | CI | 变更 | 更新时间 (UTC) |
|---|------|------|-------|-----------|------|-----|------|----------------|
| #49 | fix(progress): keep external child images across updates | free6589 | 否 | CONFLICTING | 早于基线 | ✅ success | +105/-0/9f | 2026-11-29 15:32 |
| #50 | fix(tool): render background admission receipts safely | free6589 | 否 | MERGEABLE | 早于基线 | ✅ success | +41/-13/6f | 2026-11-29 16:09 |
| #51 | fix(taskboard): do not reap locks owned by live processes | free6589 | 否 | MERGEABLE | 早于基线 | ✅ success | +57/-4/5f | 2026-11-29 16:15 |
| #56 | fix(taskboard): identify lock owners beyond reusable PIDs | free6589 | 否 | MERGEABLE | 早于基线 | ✅ success | +218/-14/10f | 2026-11-29 17:03 |
| #57 | fix(taskboard): reject dependency cycles | free6589 | 是 | MERGEABLE | 早于基线 | — none | +126/-2/7f | 2026-11-29 17:01 |
| #58 | fix(status): keep /grok status bound to the correct checkpoint | free6589 | 否 | MERGEABLE | v0.13.69 | ✅ success | +262/-45/11f | 2026-11-30 13:51 |
| #59 | fix(update): refuse upgrades when installed state is unreadable | free6589 | 否 | MERGEABLE | v0.13.69 | ✅ success | +37/-2/5f | 2026-11-30 13:42 |
| #60 | fix(run): enforce deadlines beyond Node timer limit | free6589 | 否 | MERGEABLE | v0.13.69 | ✅ success | +170/-38/10f | 2026-11-30 13:51 |
| #61 | fix(resume): keep checkpoint digests stable across JSON serialization | free6589 | 否 | MERGEABLE | v0.13.69 | ✅ success | +33/-6/5f | 2026-11-30 13:45 |
| #62 | fix(external): preserve child events across engine spawn races | free6589 | 否 | MERGEABLE | v0.13.69 | ✅ success | +295/-51/10f | 2026-11-30 13:58 |
| #63 | fix(taskboard): never steal a live writer lock | free6589 | 否 | MERGEABLE | v0.13.69 | ✅ success | +83/-5/6f | 2026-11-30 14:05 |
| #64 | fix(update): serialize concurrent plugin installs | free6589 | 否 | MERGEABLE | v0.13.69 | ❌ failure | +181/-80/5f | 2026-11-30 14:19 |
| #65 | fix(loop): dispose session cleanup listeners on unload | free6589 | 否 | MERGEABLE | v0.13.69 | ✅ success | +36/-7/5f | 2026-11-30 14:10 |

## 逐 PR 明细

### #49 fix(progress): keep external child images across updates

- URL: https://github.com/free6589/dsh-grok-workflow/pull/49
- 作者: free6589 | DRAFT: 否 | mergeable: CONFLICTING
- head: `fix/preserve-progress-images-on-update` @ `cc8017b2c420`
- base: `main` @ `55ea5e1fd9fc` (早于 v0.13.69)
- 变更: +105/-0 · 9 文件
- 创建: 2026-11-29T15:31:51Z | 更新: 2026-11-29T15:32:44Z
- labels: (无)
- CI 基线: **success** (2 个 job)
  - Node 22: completed / success
  - Node 24: completed / success
- 描述摘录: ## 问题  外部子代理的图片已经记录到进度行后，只要后续再收到一条进度事件（例如成员完成或运行结束），图片就会从页面状态中消失。  原因是客户端每次更新都会从当前状态重新拼装事件流再折叠。重放清单包含成员开工/结束、守卫、违规标记和汇总记录，却遗漏了成员已有的 `agent-image` 记录。  ## 修复  - 每次重建进度状态时，将成员行已有图片引用

### #50 fix(tool): render background admission receipts safely

- URL: https://github.com/free6589/dsh-grok-workflow/pull/50
- 作者: free6589 | DRAFT: 否 | mergeable: MERGEABLE
- head: `fix/render-background-run-admission` @ `1d4a50172131`
- base: `main` @ `55ea5e1fd9fc` (早于 v0.13.69)
- 变更: +41/-13 · 6 文件
- 创建: 2026-11-29T15:56:39Z | 更新: 2026-11-29T16:09:38Z
- labels: (无)
- CI 基线: **success** (2 个 job)
  - Node 22: completed / success
  - Node 24: completed / success
- 描述摘录: ## What changed - Render the primary tool's immediate background-run receipt as a run status, rather than treating it as a completed workflow report. - Continue to render a validat

### #51 fix(taskboard): do not reap locks owned by live processes

- URL: https://github.com/free6589/dsh-grok-workflow/pull/51
- 作者: free6589 | DRAFT: 否 | mergeable: MERGEABLE
- head: `fix/taskboard-live-lock-recovery` @ `d26612e2a857`
- base: `main` @ `55ea5e1fd9fc` (早于 v0.13.69)
- 变更: +57/-4 · 5 文件
- 创建: 2026-11-29T16:13:41Z | 更新: 2026-11-29T16:15:02Z
- labels: (无)
- CI 基线: **success** (2 个 job)
  - Node 22: completed / success
  - Node 24: completed / success
- 描述摘录: ## What changed - Before reaping an old lock, read its owner PID and ask the OS whether that process still exists. - Treat a live or unverifiable owner as locked; only reap when th

### #56 fix(taskboard): identify lock owners beyond reusable PIDs

- URL: https://github.com/free6589/dsh-grok-workflow/pull/56
- 作者: free6589 | DRAFT: 否 | mergeable: MERGEABLE
- head: `fix/taskboard-lock-pid-identity` @ `8409330fe003`
- base: `fix/taskboard-live-lock-recovery` @ `d26612e2a857` (早于 v0.13.69)
- 变更: +218/-14 · 10 文件
- 创建: 2026-11-29T16:45:26Z | 更新: 2026-11-29T17:03:26Z
- labels: (无)
- CI 基线: **success** (2 个 job)
  - Node 22: completed / success
  - Node 24: completed / success
- 描述摘录: ## What this covers  PR #51 improved stale taskboard lock recovery by checking whether the PID recorded in the lock is alive. A PID alone is not a durable process identity: after a

### #57 fix(taskboard): reject dependency cycles

- URL: https://github.com/free6589/dsh-grok-workflow/pull/57
- 作者: free6589 | DRAFT: 是 | mergeable: MERGEABLE
- head: `fix/taskboard-reject-dependency-cycles` @ `d9c9c6e445bd`
- base: `fix/taskboard-live-lock-recovery` @ `d26612e2a857` (早于 v0.13.69)
- 变更: +126/-2 · 7 文件
- 创建: 2026-11-29T16:59:00Z | 更新: 2026-11-29T17:01:52Z
- labels: (无)
- CI 基线: **none** (0 个 job)
- 描述摘录: ## What this covers  The taskboard allows forward references in `blocked_by`, but it only rejects direct self-dependencies. Two rows can therefore be created with A waiting for B a

### #58 fix(status): keep /grok status bound to the correct checkpoint

- URL: https://github.com/free6589/dsh-grok-workflow/pull/58
- 作者: free6589 | DRAFT: 否 | mergeable: MERGEABLE
- head: `fix/checkpoint-status-scan` @ `34684b067275`
- base: `main` @ `d42a9ece9949` (v0.13.69)
- 变更: +262/-45 · 11 文件
- 创建: 2026-11-30T13:27:18Z | 更新: 2026-11-30T13:51:36Z
- labels: (无)
- CI 基线: **success** (2 个 job)
  - Node 22: completed / success
  - Node 24: completed / success
- 描述摘录: ## What this fixes  This PR fixes three correctness problems in checkpoint-backed status reporting:  1. **`/grok status` could miss the newest checkpoint.** The synchronous reader 

### #59 fix(update): refuse upgrades when installed state is unreadable

- URL: https://github.com/free6589/dsh-grok-workflow/pull/59
- 作者: free6589 | DRAFT: 否 | mergeable: MERGEABLE
- head: `fix/update-refuse-unreadable-installed` @ `bce5e3ff2338`
- base: `main` @ `d42a9ece9949` (v0.13.69)
- 变更: +37/-2 · 5 文件
- 创建: 2026-11-30T13:31:30Z | 更新: 2026-11-30T13:42:50Z
- labels: (无)
- CI 基线: **success** (2 个 job)
  - Node 22: completed / success
  - Node 24: completed / success
- 描述摘录: ## What this fixes  The web update route treated `pluginManager.listBundles()` failure as if the plugin simply were not installed.  That meant a transient/unreadable profile state 

### #60 fix(run): enforce deadlines beyond Node timer limit

- URL: https://github.com/free6589/dsh-grok-workflow/pull/60
- 作者: free6589 | DRAFT: 否 | mergeable: MERGEABLE
- head: `fix/honor-long-run-deadlines` @ `9ee5e3ed2284`
- base: `main` @ `d42a9ece9949` (v0.13.69)
- 变更: +170/-38 · 10 文件
- 创建: 2026-11-30T13:35:33Z | 更新: 2026-11-30T13:51:43Z
- labels: (无)
- CI 基线: **success** (2 个 job)
  - Node 22: completed / success
  - Node 24: completed / success
- 描述摘录: ## What this fixes  `timeoutMs` is documented and validated as any non-negative safe integer, but `runWorkflow` only armed its deadline when the value was at most Node's `2^31 - 1`

### #61 fix(resume): keep checkpoint digests stable across JSON serialization

- URL: https://github.com/free6589/dsh-grok-workflow/pull/61
- 作者: free6589 | DRAFT: 否 | mergeable: MERGEABLE
- head: `fix/resume-canonical-json-undefined` @ `dda849cf31df`
- base: `main` @ `d42a9ece9949` (v0.13.69)
- 变更: +33/-6 · 5 文件
- 创建: 2026-11-30T13:36:42Z | 更新: 2026-11-30T13:45:27Z
- labels: (无)
- CI 基线: **success** (2 个 job)
  - Node 22: completed / success
  - Node 24: completed / success
- 描述摘录: ## What this fixes  The resume checkpoint `canonicalJson()` included object properties whose value was `undefined` in the digest.  Those properties disappear during `JSON.stringify

### #62 fix(external): preserve child events across engine spawn races

- URL: https://github.com/free6589/dsh-grok-workflow/pull/62
- 作者: free6589 | DRAFT: 否 | mergeable: MERGEABLE
- head: `fix/external-buffer-engine-spawn-race` @ `5e81b44e8d11`
- base: `main` @ `d42a9ece9949` (v0.13.69)
- 变更: +295/-51 · 10 文件
- 创建: 2026-11-30T13:50:33Z | 更新: 2026-11-30T13:58:29Z
- labels: (无)
- CI 基线: **success** (2 个 job)
  - Node 22: completed / success
  - Node 24: completed / success
- 描述摘录: ## What this fixes  The foreign-child bridge previously discarded every event from an unknown child while its parent had an engine spawn in flight. It did this to avoid racing the 

### #63 fix(taskboard): never steal a live writer lock

- URL: https://github.com/free6589/dsh-grok-workflow/pull/63
- 作者: free6589 | DRAFT: 否 | mergeable: MERGEABLE
- head: `fix/taskboard-lock-owner-liveness` @ `4f0a6617317f`
- base: `main` @ `d42a9ece9949` (v0.13.69)
- 变更: +83/-5 · 6 文件
- 创建: 2026-11-30T13:57:35Z | 更新: 2026-11-30T14:05:04Z
- labels: (无)
- CI 基线: **success** (2 个 job)
  - Node 22: completed / success
  - Node 24: completed / success
- 描述摘录: ## What this fixes  The taskboard lock used mtime age alone to decide that a writer had crashed. A legitimate mutation that stayed inside `load → mutate → persist` longer than `loc

### #64 fix(update): serialize concurrent plugin installs

- URL: https://github.com/free6589/dsh-grok-workflow/pull/64
- 作者: free6589 | DRAFT: 否 | mergeable: MERGEABLE
- head: `fix/update-install-concurrency` @ `55abffa91b04`
- base: `main` @ `d42a9ece9949` (v0.13.69)
- 变更: +181/-80 · 5 文件
- 创建: 2026-11-30T14:00:55Z | 更新: 2026-11-30T14:19:35Z
- labels: (无)
- CI 基线: **failure** (2 个 job)
  - Node 22: completed / failure
  - Node 24: completed / failure
  - 说明: 失败 job 为 Node 22 与 Node 24，失败步骤 `Run git diff --exit-code -- lib/` (committed lib/ 与源不同步)
- 描述摘录: ## What this fixes  The update HTTP route performs a read → install → read-back → optional rollback transaction, but concurrent POST requests were allowed to interleave.  For examp

### #65 fix(loop): dispose session cleanup listeners on unload

- URL: https://github.com/free6589/dsh-grok-workflow/pull/65
- 作者: free6589 | DRAFT: 否 | mergeable: MERGEABLE
- head: `fix/loop-listener-lifecycle` @ `0fea34ee0cd3`
- base: `main` @ `d42a9ece9949` (v0.13.69)
- 变更: +36/-7 · 5 文件
- 创建: 2026-11-30T14:08:25Z | 更新: 2026-11-30T14:10:53Z
- labels: (无)
- CI 基线: **success** (2 个 job)
  - Node 22: completed / success
  - Node 24: completed / success
- 描述摘录: ## What this fixes  `installLoop()` registered `workspace/session-stop` and `workspace/session-archived` listeners directly on the host context but discarded the disposers returned

