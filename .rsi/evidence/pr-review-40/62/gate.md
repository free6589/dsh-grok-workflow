# PR #62 gate — 隔离区红绿对照

PR: fix(external): preserve child events across engine spawn races
Head: 5e81b44e8d11472bd4a7dbdf44f7f1405f2c7214 (fix/external-buffer-engine-spawn-race)
Base: d42a9ece994939cb8e0d616c25a8fc8dd3420be7 (origin/main)
Isolation: shared clone at .tmp/iso-pr-review-40/clone, `npm ci` with workspace-local HOME/cache. Per-PR branch `gate/pr-62` = origin/main merged with PR head (real merge commit), content parity verified.

## 与 origin/main 冲突检查
- `git merge --no-edit pr-62` onto origin/main → exit 0, no conflicts.
- `git diff origin/main gate/pr-62` == `git diff origin/main pr-62` → parity OK.

## 绿（head 源码 + head 测试，经合并后的 gate/pr-62）
- typecheck: `npm run typecheck` → exit 0
- lint: `npm run lint` → exit 0, 0 errors (17 warnings — 1 more than base's 16; non-blocking)
- spec: `npx vitest run test/external.spec.ts` → 1 file, 21/21 tests passed
- verify:lib: `node scripts/verify-lib.mjs` → `lib/ at 5e81b44e is the build of src/ at 5e81b44e (357 files, byte-identical)`

## 红（base 源码 + head 测试，仅还原 test/external.spec.ts）
- `npx vitest run test/external.spec.ts` → 1 file failed, 1 failed | 20 passed (21)
- 失败断言: `test/external.spec.ts:403` — 期望 spawn 窗口内结束的外部子代理在窗口关闭后被回放（PROGRESS_AGENT_START 记录出现）；base 直接丢弃，未回放。

## 结论
回归测试真实有效（无修复则红，有修复则绿）。门禁 PASS。
