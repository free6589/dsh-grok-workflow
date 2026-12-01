# PR #71 冲突检查

`head` = 145e8757f10155093058484f4f8a12a7813b8c66
`origin/main` = f0a1180c016b51be29b0fd68807a399f526806f2
`merge-base` = 23c2a8bc510fd7af5d642a476e5baee391d255e5
origin/main 是 head 的祖先 = no
`git merge-tree --write-tree origin/main $head` 冲突行数 = 0
behind / ahead (origin/main...head) = 16	7
head 相对 main 改动的文件: lib/client.js src/client/index.js src/client/task-panel.js test/panel-links.spec.ts 

head 落后 main 16 个提交，需检查。

## 复审（origin/main 前进到 30490ef4b11bab1b99c3cae2b0e60c9e8a838b87 之后）
`merge-tree` exit=1，CONFLICT 行数=4
冲突文件: (content),
