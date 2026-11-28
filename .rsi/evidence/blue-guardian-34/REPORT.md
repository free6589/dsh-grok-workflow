# 蓝闪 + 守卫位置修复证据（fix/blue-guardian-34）

- 日期：2026-11-28 · 级别：CONFIRMED（源码 + 本机 Chromium 实测 + 相关 spec）
- 分支：`fix/blue-guardian-34`（基线 v0.13.64 `66fd083`），只提交到本分支，不合 main、不 push
- 远程动作说明：本轮验证**只用本机方式**（本机单测/门禁 + 本机 Chromium 量测），
  未碰用户 SSH/phone/harness；此前误用的 phone 工具已停用（见 lead 叫停确认）。

## 1. 根因（已定位到行）

`src/client/progress-tab.js` 第 2385/2387 行（PROGRESS_CSS）：

- `.gw-progress-corner` 是 14px 小方块（守卫徽标本体），上一轮（`f3c295d`）
  把它从 `position: relative` 改成 `position: static`（为了解决压住状态字）。
- 但 `.gw-progress-corner-fill`（徽标里的填充色块，带 `gw-progress-breathe` 呼吸动画）
  仍是 `position: absolute; inset: 2px` —— 父层 `static` 接不住 `absolute` 子层，
  色块按最近的定位祖先（整页 `.gw-progress { position: relative }`）定位，
  `inset: 2px` 撑满整页约 1436×478，呼吸动画带动整页一闪一闪。CONFIRMED。

守卫位置问题（底部大块 vs 右上角小方块）查清结论：

- 主线单调用点（`progress-tab.js:3563`），`detailsOpen` 默认 `false`（`:3386`），
  详情（含 Guardian 四格）默认 `hidden`，平时只剩右上角 14px 小方块。CONFIRMED。
- 用户截图底部大块 = 以下之一：①版本没升（live 在验证时为 `#v0.13.64`，已含角标改动；
  旧版 Guardian 是底部常驻大卡）；②点开态（`aria-expanded=true` 时详情整行展开，
  属正常行为，点徽标即收起）。代码侧无需再改，修法 = 升到含本修复的版本 + 默认收起保持。

## 2. 修了什么（只动 1 行 CSS + 重建产物 + 5 行测试断言）

| 文件 | 改动 |
| --- | --- |
| `src/client/progress-tab.js:2385` | `.gw-progress-corner`：`position: static` → `position: relative`，加 `overflow: hidden`。填充块 `absolute; inset: 2px` 重新以 14px 方块为定位范围，变成 10×10 内容盒内 8×8 色块；呼吸动画只在小方块里动。`static` 流式排布不变（仍 `flex: none; align-self: center; margin-inline-start: 0`），不压状态字 |
| `src/client/index.js` / `lib/client.js` | 碎片重拼装 + `build-client.mjs` 重建（`cmp` 无输出，字节一致） |
| `test/client.spec.ts`（+5 行） | 钉死：`corner` 必须 `position: relative` + `overflow: hidden`，`fill` 必须 `position: absolute` + `inset: 2px`，且 `corner` 不得再回 `static` |

`git diff --stat`（产物除外，源码只 1 行）：

```text
lib/client.js              | 2 +-
src/client/index.js        | 2 +-
src/client/progress-tab.js | 2 +-
test/client.spec.ts        | 5 +++++
4 files changed, 8 insertions(+), 3 deletions(-)
```

## 3. 本机验证（未碰远端，只跑本机）

门禁（逐字命令 + 结果）：

```text
npx tsc --noEmit                                   # EXIT 0
npm run lint                                       # 14 warnings, 0 errors（与基线一致，既有）
npm run verify:lib                                 # lib/ 与 src/ 字节一致（345 files）EXIT 0
npx vitest run test/client.spec.ts test/progress-panel.spec.ts \
  test/soak-gaps-responsive.spec.ts test/overlap-readings-name.spec.ts
# Test Files 4 passed (4) · Tests 222 passed (222)
```

三档屏本机 Chromium 量测（`.tmp/measure-blue.mjs`，playwright 调本机
`/usr/bin/chromium --no-sandbox`，shipped PROGRESS_CSS 真实布局，
读数见 `readings.json`，截图见 `shots/progress-{1440,768,390}.png`）：

| 视口 | 徽标 rect | 填充 rect | 填充面积 | 填充∩徽标 | 填充×16卡最大重叠 | 徽标×16卡最大重叠 | 详情宽/页宽 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1440 | (1422,18,14,14) | (1425,21,8,8) | 64 | 64（全在内） | **0** | **0** | 1432/1440 整行 |
| 768 | (750,18,14,14) | (753,21,8,8) | 64 | 64（全在内） | **0** | **0** | 760/768 整行 |
| 390 | (372,18,14,14) | (375,21,8,8) | 64（此前约1436×478整页） | 64（全在内） | **0** | **0** | 382/390 整行 |

- 蓝闪根除：填充 8×8 锁在 14px 方块内（`fillInsideBadge == fillArea == 64`），
  不再有整页尺寸色块；呼吸动画选择器未动，只作用于小方块内填充。
- 守卫默认：徽标与 16 张卡片重叠全 0；详情默认 `hidden`（spec 钉死），
  点开整行（`detailsFullRow: true`），底部无常驻大块。

## 4. 真机实测（按规矩：本地本机方式，不碰 SSH/phone/harness）

- 本机 Chromium（`/usr/bin/chromium` 155.0.8059.84，`--no-sandbox`，playwright 驱动）
  三档视口真实渲染 + `getBoundingClientRect` 实测 + 截图（上表 + shots/）。
- 未做 fork-profile 真机上 Web GUI 点开验证（用户叫停：不许碰 SSH/phone/harness）。
  该项记为 `NOT_RUN`（非失败），待 lead/用户在合规环境下补做。
- 因此“能不能合”的判断为：**本分支代码可合（门禁全绿+量测全过），
  但按用户最新规矩，真机点开验证补做前不合**。
