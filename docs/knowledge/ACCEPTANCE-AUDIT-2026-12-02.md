# 验收链路审查记录（2026-12-02）

审查范围：任务级 Worker → Verifier → Supervisor、报告 Host 校验、进度页三格验收。本文区分已在本 PR 修复的问题与仍需后续处理的验收缺口；未把“证据字符串非空”误写成“证据已被真实验证”。

## 本 PR 修复

### A-01：Supervisor 重试可能清除 Verifier 的失败状态（高）

位置：`src/script-parts/main.ts`，`runTaskSupervisor`。

原逻辑允许 Verifier 已失败后仍启动 Supervisor。Supervisor 的 transport re-fire / format resubmit 成功时会执行 `state.attemptFailure = null` 和 `state.verifyError = ''`。这会抹掉前一阶段的失败状态；但最终报告仍保存原 Verifier 结果，可能出现 attempt 标记通过、verification 内容却失败的矛盾记录。Host 校验随后拒绝报告，造成整次工作流报告失败。

修复：Supervisor 只在执行结果存在、Verifier 结果存在且 Verifier 已通过时启动。Supervisor 仍然可以否决通过结果，但不能替代失败或缺失的 Verifier。

### A-02：验收总卡把“未执行”当成“已完成”（高）

位置：`src/client/progress-tab.js` 的 `derivePanelGraph`。

原逻辑只在 isolated/真机格明确 failed 时把验收总卡标红。运行结束为 completed 时，即使真机格是 pending，或者账面格/用户视角格失败，总卡仍可能显示 done。页面的三格灯虽然显示未完成，验收总状态却给出相反结论。

修复：任一格 failed，总卡 failed；运行已 completed 但仍有 pending/doing 格，总卡保持 pending/doing；只有三格全部 done 且运行 completed，总卡才显示 done。同步更新生成文件和模型测试。

### A-03：Host 报告校验允许未通过任务出现在 confirmed（高）

位置：`src/report.ts`，confirmed ledger 校验。

原逻辑只检查 confirmed 条目是否能在任务最后一次 Verifier 结果中找到同样的 criterion/evidence，没有检查任务本身是否 verified。partial/failed 报告因此可以把 failed/blocked task 的某条 met=true 证据列为 confirmed。

修复：confirmed 条目必须属于 status=verified 的任务，并新增回归测试。

## 仍需处理的验收缺口

### A-04：一条 checkedEvidence 可以给多个验收标准“背书”（高）

位置：`src/script-parts/schemas.ts` 的 `checkVerification`。

当前只要求 `checkedEvidence.length > 0`。即使任务有十条 acceptance criteria，Verifier 只返回一条笼统的 checkedEvidence，也可能通过。每条 criterion 自己有 evidence 文本，但程序没有要求它指向哪一条 checkedEvidence。

建议：给每条 criterion 增加 evidence IDs，要求至少一条可追溯的独立证据支持；对不适合机械绑定的语义标准，明确标记为 semantic review。

### A-05：evidence locator 没有被 Host 解析或核实（高）

位置：`src/script-parts/schemas.ts`、`src/report.ts`。

`file:///not-found`、虚构 URL 或不存在的路径，只要字符串非空，就能作为 locator 进入验收记录。Host 注释也明确说明它不读取文件系统、不重跑命令。当前“checked”实际代表模型自述检查过，不代表 Host 观察到该对象存在。

建议：由 DSH Host 工具运行时捕获文件/命令/HTTP 等真实观察，模型只能引用 Host 签发的 evidence ID。

### A-06：Verifier 的 commandsRun 不参与通过判定（中高）

位置：`src/script-parts/schemas.ts` 的 `checkVerification`。

Verifier 可以返回 `verdict=pass`、所有 criterion met=true，同时 commandsRun 为空或包含 failed/not_run；当前通过判定不读取 commandsRun。若任务标准明确要求运行测试或命令，报告可能与自身执行记录矛盾。

建议：把验收标准声明为 command/test 类型时，要求绑定实际命令结果；不要对所有探索性命令一刀切。

### A-07：Worker 报告测试失败仍可能进入 Verifier 通过路径（中高）

位置：`src/script-parts/schemas.ts` 的 `normalizeExecution` / `checkVerification`。

Worker 的 `testsRun` 会保留 failed 状态，但 checkVerification 只检查 execution.status 是否为 completed，不检查失败测试。Worker 可同时自报 completed 和 testsRun.failed，Verifier 再给出 pass，任务仍可能 verified。

建议：对明确列入验收契约的测试执行结果做确定性门禁；非验收测试作为诊断信息保留。

### A-08：issues 与 verdict/criteria 缺少程序一致性校验（中）

位置：`src/script-parts/schemas.ts` 的 `checkVerification`。

Prompt 要求 issues 只记录阻塞问题，并要求每个阻塞问题反映到 verdict=fail 或 met=false；程序却完全不校验这条一致性。模型若返回 verdict=pass、全部 met=true，同时 issues 写有“发现阻断性安全漏洞”，当前仍可能通过，只会被放进 uncertainties。

建议：把 issue 严重性结构化为 blocking/non-blocking；blocking issue 必须阻止 PASS。

### A-09：low confidence 仍能形成 verified（中）

位置：`src/script-parts/schemas.ts` 的 `checkVerification`，以及 `src/script-parts/main.ts` 的报告合成。

confidence=low 目前只追加 uncertainty，不阻止任务 verified。对普通事实问答这可能合理，但对安全、发布、数据迁移等高风险任务，低置信度仍然全绿会误导操作者。

建议：引入任务风险级别；高风险任务 confidence=low 应转为 INCONCLUSIVE 或要求额外复核，而不是全局禁止低置信度通过。

### A-10：后续波次修改共享产物后，先前验收证据不会失效（高）

位置：`src/script-parts/main.ts` 的 `runWaves`。

上游任务通过后，其 confirmed evidence 会保留；后续波次可以继续修改相关文件。当前没有 criterion/artifact 依赖图，也没有在共享产物变化后使上游证据失效并触发复验。若任务计划把同一文件拆成多个顺序任务，前一任务的“已通过”可能不再代表最终文件状态。

建议：记录 evidence 对应的 artifact hash / commit diff；后续任务改变依赖产物时，失效相关证据并重验受影响标准。

## 推荐优先级

1. 先完成 A-04 至 A-08：证据绑定、真实观察和确定性门禁。
2. 再做 A-10：产物变化后的证据失效。
3. 最后按风险等级处理 A-09，避免把所有普通任务都升级成人工验收。
