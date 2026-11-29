# 冲突检查（对 origin/main）

## 主检查

查询时刻 2026-11-30T01:06:38+08:00，仓库 `/home/fish/projects_mine/dsh-grok-workflow`。

```
$ git merge-base origin/main 300440534afc6c1f0cdfde2bd1962df32f4a2277
55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e
MB_EXIT=0

$ git merge-tree --write-tree origin/main 300440534afc6c1f0cdfde2bd1962df32f4a2277
e17e168417093cf60da1cabc40ad9742de0c0883
MERGETREE_EXIT=0
```

- merge-base = `55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e`，正好等于 `origin/main` 当前 tip，说明 PR 分支就是基于当前 main 的，没有落后提交。
- `git merge-tree --write-tree` 退出码 0，输出只有一行合并后的树 id（`e17e1684…`），没有 `CONFLICT` 行、没有冲突路径列表。**无冲突。**
- 原始输出：`logs/merge-tree.log`。

## 补充检查（同一时刻，不改变主结论）

1. **对本地 main tip `1cc27b1` 也跑一次**：`git merge-tree --write-tree 1cc27b12dcf25aabd427e5b113fdb02686216aab 300440534afc6c1f0cdfde2bd1962df32f4a2277` → 退出码 0，树 `1b70934a79a15517a00e21cf0c10c75cd1b07f01`。本地 main 比 `origin/main` 多的那个提交只改了 `.rsi/evidence/pending-requirements-2026-11-29.md`，与 PR 的 10 个文件无交集，所以即便按本地 main 算也不冲突。
2. **与 #52 的合并（只作对照，不产出 #52 判定）**：`git merge-tree --write-tree 30044053 ccabe66`（#52 head）→ **退出码 1**，冲突仅在两个单行 sourcemap：`lib/external.d.ts.map`、`lib/external.js.map`；`src/external.ts` 与 `test/external.spec.ts` 都 `Auto-merging` 成功。两 PR 的 merge-base 同为 `55ea5e1`。含义：谁后合谁重跑 `npm run build` 重生成 lib 即可，无需人工改源码。原始输出 `logs/pr52-55-mergetree.txt`，对照用 diff `logs/pr52-compare-only.diff`。

## 冲突结论

本 PR 合入当前 `origin/main` 无文本冲突，也不存在「与 main 的文档条目互相覆盖」的情况：`docs/knowledge/{STATE,HANDOFF}.md` 的改动是在 main 现有首条之前插入新条目并保留旧条目，`VALIDATION.md`/`.rsi/ROUND.md` 是末尾追加，三个 hunk 都能落在 main 的对应位置上（merge-tree 已实测）。

## 状态标记

- merge-base = `55ea5e1`：`CONFIRMED`（命令输出）。
- `merge-tree --write-tree origin/main <head>` 退出码 0、无冲突：`CONFIRMED`（`logs/merge-tree.log`）。
- 对 `1cc27b1` 无冲突：`CONFIRMED`。
- 与 #52 合并冲突于两个 sourcemap：`CONFIRMED`（`logs/pr52-55-mergetree.txt`）；该条仅作对照说明。
