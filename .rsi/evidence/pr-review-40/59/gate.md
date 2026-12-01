# PR #59 gate — 隔离区红绿对照

PR: fix(update): refuse upgrades when installed state is unreadable
Head: bce5e3ff2338a2b9b232241df84f909ebdacddd5 (fix/update-refuse-unreadable-installed)
Base: d42a9ece994939cb8e0d616c25a8fc8dd3420be7 (origin/main)
Isolation: shared clone at .tmp/iso-pr-review-40/clone, `npm ci` with workspace-local HOME/cache. Per-PR branch `gate/pr-59` = origin/main merged with PR head (real merge commit), content parity verified.

## 与 origin/main 冲突检查
- `git merge --no-edit pr-59` onto origin/main → exit 0, no conflicts.
- `git diff origin/main gate/pr-59` == `git diff origin/main pr-59` → parity OK (merge result carries exactly the PR's changes, nothing extra, nothing dropped).

## 绿（head 源码 + head 测试，经合并后的 gate/pr-59）
- typecheck: `npm run typecheck` (tsc -p tsconfig.json --noEmit) → exit 0
- lint: `npm run lint` (oxlint src test) → exit 0, 0 errors (16 pre-existing warnings)
- spec: `npx vitest run test/update-surface.spec.ts` → 1 file, 29/29 tests passed
- verify:lib: `node scripts/verify-lib.mjs` → `lib/ at bce5e3ff is the build of src/ at bce5e3ff (357 files, byte-identical)`

## 红（base 源码 + head 测试，仅还原 test/update-surface.spec.ts）
- `npx vitest run test/update-surface.spec.ts` → 1 file failed, 1 failed | 29 passed (30)
- 失败断言: `test/update-surface.spec.ts:438` — expects `status` 503 + `code: 'update/current'`; base returns 502 (route proceeds because the unreadable state check is absent).

## 结论
回归测试真实有效（无修复则红，有修复则绿）。门禁 PASS。
