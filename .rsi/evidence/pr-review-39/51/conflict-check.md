# PR #51 冲突检查

- merge-base：**`55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e`**（`git merge-base origin/main d26612e2a857`，即 `origin/main` 本身就是 merge-base）
- 命令：`git merge-tree --write-tree origin/main d26612e2a857`
- 退出码：**0**
- 输出：`a0b102809ebc3708c5f77543c6b71b75df9eaa8d`（写入树 OID）
- 冲突结论：**无冲突**（退出码 0 且无 `CONFLICT` 段，合并结果可直接落树）

原始输出：[logs/conflict-check.log](logs/conflict-check.log)。

## 与主树 HEAD 偏差的说明

`conflict-check` 以 `origin/main = 55ea5e1` 为基，与 PR base 一致；本地 `main` 的 HEAD 为 `1cc27b1`（比 `origin/main` 多一个 docs-only 提交，详见 [README.md](README.md) 与 [logs/env.txt](logs/env.txt)）。这不影响本 PR 与 `origin/main` 的合并结论。
