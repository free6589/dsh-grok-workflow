# PR #73 冲突检查

`head` = 49bd8d5fbfd059c353d6a49fc45bcca6eaef68b9
`origin/main` = f0a1180c016b51be29b0fd68807a399f526806f2
`merge-base` = 23c2a8bc510fd7af5d642a476e5baee391d255e5
origin/main 是 head 的祖先 = no
`git merge-tree --write-tree origin/main $head` 冲突行数 = 0
behind / ahead (origin/main...head) = 16	5
head 相对 main 改动的文件: lib/client.js src/client/index.js src/client/progress-tab.js test/progress-screen-walk.spec.ts 

head 落后 main 16 个提交，需检查。

## 复审（origin/main 前进到 30490ef4b11bab1b99c3cae2b0e60c9e8a838b87 之后）
`merge-tree` exit=0，CONFLICT 行数=0
冲突文件: 无
