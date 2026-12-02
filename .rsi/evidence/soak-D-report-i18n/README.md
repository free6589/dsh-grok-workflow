# soak-D：交付报告与状态回执 i18n（PR #102）

- **分支**：`fix/soak-D-report-i18n`
- **base**：`origin/main` = `a168e3c0`
- **head**：`6e9acbbd`（实现 `f9a26be3` → 空提交 `d2666057` 触发 CI → 证据 `6e9acbbd`）
- **PR**：https://github.com/free6589/dsh-grok-workflow/pull/102 （Refs #86，未合并）

## 问题（CONFIRMED，读码 + 实测渲染）

`src/report.ts` 早就有语言参数（`planWaveReason` / `stopNarration` / `guardLine` 都收 `lang`），
但 `renderReport` 与 `renderAuditTrail` 的调用点把 `'en'` 写死。于是中文界面上：进度页是中文，
运行结果整段英文（报告头、字段标签、任务行、诊断块、整份审计记录、工具回执）。

## 改动

1. `src/report-copy.ts`（新）：中英两张文案表同键并列（`REPORT_COPY`、`RECEIPT_COPY`）。
2. `renderReport(report, { lang })` / `renderAuditTrail(report, lang)`：语言穿到底；默认 `en`。
3. `src/index.ts`：工具 render 在**渲染时**从 `locale` 设置投影取语言，交给报告 / 审计 / 回执。

边界：机器数据（id / 路由 / 命令 / 路径 / `check=pass verify=pass` / 审计行内字段键）两语言都原样；
英文默认输出逐字节不变（`src/carryover.ts` 靠这些英文签名跨轮读回旧报告）。

## 门禁（本地实测）

| 命令 | 结果 |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0（0 warn / 0 err，234 文件） |
| `npx vitest run` | exit 0 — 136 文件 / **2394 例**全绿（改前 2373 例） |
| `npm run verify:lib` | exit 0 — `lib/` 与 `src/` 构建逐字节一致（357 文件） |

## 逐字节比对（关键证据）

用同一夹具分别 import **HEAD 构建的 `lib/report.js`** 与新构建，渲染 11 个用例：
默认 / `lang:'en'` / `showDiagnostics` / `auditTrail` / 守卫+在飞 / `renderAuditTrail`×2 /
三种 failure report / 截断报告 → **全部 `SAME`**。

比对过程中抓到一个真 bug：审计正文缩进被加了两遍（`    Task objective:` 应为两个空格），
已修，并在 `test/report-i18n.spec.ts` 里钉死。

## 远端 CI

- run `46932740869`（`workflow_dispatch`，head SHA `6e9acbbd` = 最终 PR head）：**Node 22 与 Node 24 都是 success**。
- run `46932049963`（更早的 `d2666057`）同样双版本 success。
- 说明：PR checks 面板对 `pull_request` 事件一直没有出现 run（其他分支正常，属平台侧识别问题），
  因此用同一 SHA 上的 `workflow_dispatch` 跑同一套 `.github/workflows/ci.yml` 拿到绿。

## 未做

- 真机隔离 soak：`NOT_RUN`（本块纯呈现层，无引擎/路由/判定语义变化）。
- 未合并、未发版、未打 tag、未碰 live。
