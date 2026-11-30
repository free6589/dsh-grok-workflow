# PR #61 gate — 隔离区红绿对照

PR: fix(resume): keep checkpoint digests stable across JSON serialization
Head: dda849cf31df93040f54ba655918349b48575a03 (fix/resume-canonical-json-undefined)
Base: d42a9ece994939cb8e0d616c25a8fc8dd3420be7 (origin/main)
Isolation: shared clone at .tmp/iso-pr-review-40/clone, `npm ci` with workspace-local HOME/cache. Per-PR branch `gate/pr-61` = origin/main merged with PR head (real merge commit), content parity verified.

## 与 origin/main 冲突检查
- `git merge --no-edit pr-61` onto origin/main → exit 0, no conflicts.
- `git diff origin/main gate/pr-61` == `git diff origin/main pr-61` → parity OK.

## 绿（head 源码 + head 测试，经合并后的 gate/pr-61）
- typecheck: `npm run typecheck` → exit 0
- lint: `npm run lint` → exit 0, 0 errors (16 pre-existing warnings)
- spec: `npx vitest run test/resume-validator.spec.ts` → 1 file, 21/21 tests passed
- verify:lib: `node scripts/verify-lib.mjs` → `lib/ at dda849cf is the build of src/ at dda849cf (357 files, byte-identical)`

## 红（base 源码 + head 测试，仅还原 test/resume-validator.spec.ts）
- `npx vitest run test/resume-validator.spec.ts` → 1 file failed, 1 failed | 20 passed (21)
- 失败断言: `test/resume-validator.spec.ts:235` — `validateResumeCheckpoint(JSON.parse(JSON.stringify(sealed))).ok` 期望 true；base 的 digest 保留了 `undefined` 属性，round-trip 后 digest 不匹配 → 校验失败。

## 结论
回归测试真实有效（无修复则红，有修复则绿）。门禁 PASS。
