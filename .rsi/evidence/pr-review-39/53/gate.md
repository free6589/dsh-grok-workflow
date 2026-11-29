# PR #53 门禁与负控

## 隔离环境

| 项 | 值 |
| --- | --- |
| head worktree | `/tmp/pr53-wt.5HWe0q/repo` @ `bd852a6465bca84130f8bf56233ff4c686547bad` |
| base worktree | `/tmp/pr53-base.vkCkID/repo` @ `55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e` |
| `node_modules` | 软链 `/home/fish/projects_mine/dsh-grok-workflow/node_modules`（两边各自软链一次） |
| node / npm | v26.8.1 / 11.19.0 |
| OS | Linux 7.2.11-arch1-1 |
| 采集时刻 | 2026-11-30T01:41–01:42 +08:00（每条日志首行带 `cwd=` 与 `head=`／`base_head=`） |

四条门禁全部在 head worktree 内跑，主树未执行任何 build/lint/tsc。两个 worktree 已在收尾时
删除（`logs/cleanup.txt`）。

## 1. typecheck

```
# cmd: npx tsc -p tsconfig.json --noEmit
exit=0
```

无诊断输出，退出 0（`logs/typecheck.log`）。

## 2. lint

```
# cmd: npm run lint
Found 16 warnings and 0 errors.
Finished in 145ms on 228 files with 96 rules using 6 threads.
exit=0
```

退出 0，16 warnings / 0 errors（`logs/lint.log`）。

## 3. 相关 spec

```
# cmd: npx vitest run test/block-preview.spec.ts
 ✓ test/block-preview.spec.ts (96 tests) 79ms
 Test Files  1 passed (1)
      Tests  96 passed (96)
exit=0
```

退出 0，96 passed（`logs/spec-pr-head.log`）。

## 4. lib 一致性

```
# cmd: npm run verify:lib
client bundle assembled: 479845 bytes → src/client/index.js
client bundle: 488449 bytes → lib/client.js
lib/ at bd852a6 is the build of src/ at bd852a6 (357 files, byte-identical)
exit=0
```

退出 0，357 文件逐字节一致（`logs/verify-lib.log`）。

## 5. 负控（base `55ea5e1` + PR 的 spec）

- base worktree 原 spec 的 sha256 为 `c248383bff12e2692e80e6d4c42dfc762077f88374341dca72f4aa16fb1e1d07`；
  把 PR head 的 `test/block-preview.spec.ts` 原样覆盖过去后为
  `78e31661c8cf73a0c2a46fbc635b1a5618d7d97c25a6f639119f64d49ae621f3`，`diff -q` 无差异。
- 命令：`npx vitest run test/block-preview.spec.ts`（见 `logs/spec-negctrl-base.log` 首三行）

```
 × 跨会话预览总数超过 undefined 时，淘汰全局最旧项 5ms
AssertionError: expected undefined to be defined
 ❯ test/block-preview.spec.ts:318:39
 Test Files  1 failed (1)
      Tests  1 failed | 95 passed (96)
exit=1
```

退出 1，1 failed / 95 passed。

### 负控结论（如实）

红绿成立：同一份 spec 在 head 上 96 全过，在 base 上 1 失败。

**但红的原因不是「内存未受限」。** base 上 `BLOCK_INTAKE_LIMITS.previewsTotal` 不存在，用例
标题插值成 `undefined`，循环上界 `0 < undefined + 1` 即 `0 < NaN` 为假，循环体一次都没执行，
`ids` 为空数组，于是 `previewById(ids[1] ?? '')` 得到 `undefined` 触发断言。也就是说这条用例
在 base 上失败，是因为**新常量缺失**；它确实钉住了「新常量存在」以及「插到上限+1 条后第 1 条
被淘汰、第 2 条与末条存活」，但「跨会话全局上限」这一行为本身没有一条能在 base 上以「内存
增长」形态变红的用例直接锁住——与 `diff-review.md` §5.2、`verdict.md` 建议 2 一致，属建议项，
不阻断。

## 6. 汇总

| 门禁 | 命令 | 退出码 | 结果 |
| --- | --- | --- | --- |
| typecheck | `npx tsc -p tsconfig.json --noEmit` | 0 | 无诊断 |
| lint | `npm run lint` | 0 | 16 warnings / 0 errors |
| spec | `npx vitest run test/block-preview.spec.ts` | 0 | 96 passed |
| lib | `npm run verify:lib` | 0 | 357 文件逐字节一致 |
| 负控 | base 上跑同一 spec | 1 | 1 failed / 95 passed（红因见 §5） |
