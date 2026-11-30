# PR #60 gate — 隔离区红绿对照

PR: fix(run): enforce deadlines beyond Node timer limit
Head: 9ee5e3ed2284aae1d985bdd9486f0ecebfa8c2c4 (fix/honor-long-run-deadlines)
Base: d42a9ece994939cb8e0d616c25a8fc8dd3420be7 (origin/main)
Isolation: shared clone at .tmp/iso-pr-review-40/clone, `npm ci` with workspace-local HOME/cache. Per-PR branch `gate/pr-60` = origin/main merged with PR head (real merge commit), content parity verified.

## 与 origin/main 冲突检查
- `git merge --no-edit pr-60` onto origin/main → exit 0, no conflicts.
- `git diff origin/main gate/pr-60` == `git diff origin/main pr-60` → parity OK.

## 绿（head 源码 + head 测试，经合并后的 gate/pr-60）
- typecheck: `npm run typecheck` → exit 0
- lint: `npm run lint` → exit 0, 0 errors (16 pre-existing warnings)
- spec: `npx vitest run test/run-deadline.spec.ts test/timeout-config.spec.ts` → 2 files, 15/15 tests passed (run-deadline 2, timeout-config 13)
- verify:lib: `node scripts/verify-lib.mjs` → `lib/ at 9ee5e3ed is the build of src/ at 9ee5e3ed (357 files, byte-identical)`

## 红（base 源码 + head 测试，仅还原 test/run-deadline.spec.ts、test/timeout-config.spec.ts）
- `npx vitest run` 同两文件 → 2 files failed, 3 failed | 12 passed (15)
- 失败: run-deadline.spec.ts（base 无 `armRunDeadline` 导出 → 加载失败）与 timeout-config.spec.ts 的“超 Node 定时器上限的 deadline”用例（run 保持 running，未产生 Timeout，`test/timeout-config.spec.ts:140`）。

## 结论
回归测试真实有效（无修复则红，有修复则绿）。门禁 PASS。
