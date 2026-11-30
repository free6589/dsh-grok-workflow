# PR 批审查合并摘要（pr-batch-a: #50 #56 #57 #58）

日期: 2026-11-30（Asia/Singapore）
执行: agent-2（执行代理，子代理树 root=lead）
基线: origin/main d42a9ece
隔离区: `git worktree add --detach .tmp/wt-review origin/main`（已移除），npm ci 使用工作区内缓存，未触碰主树/线上。

## 结果表
| PR | 状态(前→后) | Diff摘要 | CI | 隔离门禁(红绿) | 冲突 | 判定 | 合并 |
|----|------------|----------|----|----------------|------|------|------|
| #50 | OPEN→MERGED | 6 文件 +41/−13 | N22 pass, N24 pass | 绿 32/32；红 1 fail（渲染器 src/index.ts:300） | 无（基于 main） | 合 | gh pr merge 50 --merge → 279b2762 |
| #56 | OPEN→OPEN | 10 文件 +218/−14（相对 #51 分支） | N22 pass, N24 pass | 绿 28/28；红 2 fail（锁超时 store.ts:530） | 叠在 #51 分支上（不在 main） | 不合 | 未合并 |
| #57 | OPEN/DRAFT→OPEN/DRAFT | 7 文件 +126/−2（相对 #51 分支） | 无检查（draft） | 绿 29/29；红 2 fail（环拒绝 spec:233） | DRAFT + 叠在 #51 分支上 | 不合 | 未合并，未 ready |
| #58 | OPEN→MERGED | 11 文件 +262/−45 | N22 pass, N24 pass | 绿 4/4；红 4/4 fail | 无（基于 main） | 合 | gh pr merge 58 --merge → 9a1f466d |

## 关键判定依据
- #56/#57 的 baseRefName 是 `fix/taskboard-live-lock-recovery`（PR #51 分支 tip d26612e2），**不是 main**。
  `git merge-base --is-ancestor origin/fix/taskboard-live-lock-recovery origin/main` 为假，即 #51 分支不在 main。
  故 #56/#57 的 head 在 origin/main 之外含 #51 的提交（b81364e8/3bd7ce39/f12bb04b/d26612e2）。
  `gh pr merge` 只会把 head 并入其声明基底（#51 分支），不会进 main，且会改动须保持 open 的 #51 分支 → 不执行。
- #51 保持 OPEN 未被触碰；#56 保持 OPEN；#57 保持 OPEN/DRAFT（未执行 gh pr ready 57，因其无法并入 main，ready 无意义且会改动原状）。
- 所有 PR 自身代码门禁均 PASS（typecheck 0、lint 0 errors、相关 spec 绿、红绿对照有效）。
- 主树未被污染：本地 main HEAD 仍为基线 d42a9ece（未做本地提交/合并）；唯一未跟踪项为意图内的 .rsi/evidence/pr-review-40/；隔离 worktree 已移除。
- 无 force-push、无 tag 改动。

## 证据
每 PR: `.rsi/evidence/pr-review-40/<PR号>/{ci.txt,diff.patch,gate.md,verdict.md}`。
