# 冲突检查 —— PR #54

- 查询时刻：2026-11-30T00:57:38+08:00（`logs/merge-base.txt`）
- 三个 SHA（`logs/merge-base.txt`）：

| 名称 | SHA |
| --- | --- |
| head（PR） | `ba6136cc88785d45d118825223b72f7bf45ecd33` |
| origin/main | `55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e` |
| merge-base(origin/main, head) | `55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e` |

merge-base 就是 `origin/main` 本身：PR 是在当前 main 之上单线叠加的，中间没有别的合并把 main 推走。

## merge-tree 实际执行

命令：

```
timeout 120 git merge-tree --write-tree origin/main ba6136cc88785d45d118825223b72f7bf45ecd33
```

- 退出码：**0**
- stdout（`logs/merge-tree.out`）：

```
ea38e316caa1e032659b4633702bd1c1f8dc6a4e
```

- stderr（`logs/merge-tree.err`）：空
- 冲突路径：**无**（退出 0 且只打印一个树 OID，不带冲突段；`--write-tree` 有冲突时会以非零退出并列出冲突路径）

## 交叉验证

- `gh pr view 54` 的 `mergeable` = `MERGEABLE`、`mergeStateStatus` = `CLEAN`（`logs/pr-view-raw.json`），与本地的 `merge-tree` 结论一致。
- 另一侧的支撑：PR 只改 `src/dispatcher/policy.ts`、两个 spec 和 4 个 `lib/dispatcher/policy.*`，与 `origin/main` 的 merge-base 是 main 顶点；远端 CI 的两个 Node 版本也都 `SUCCESS`（`ci-status.md`），说明在合并预览上跑过全量门禁。

## 结论

**无冲突，可以直接合并。** 该判定为本轮 `merge-tree` 实测 + `gh` 的 mergeable 两项一致，不是从 diff 推的。
