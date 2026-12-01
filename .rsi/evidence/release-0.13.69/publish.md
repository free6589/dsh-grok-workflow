# v0.13.69 发版记录（publish）

仓库：`/home/fish/projects_mine/dsh-grok-workflow`
执行时间：2026-11-30 04:25–04:29 (+08:00)
上一步：release-prep 已在本地 main 做出发布提交 `e5fdb24`，未打 tag、未 push。

结论：**已发布**。远端 main 与 tag 都指向发布提交，Release run `success`，GitHub Release 已上线且资产正确，旧 tag 一个都没动。

---

## 0. 开工前状态

命令：

```
git status --short --branch
git log --oneline -5
git rev-parse HEAD origin/main
git ls-remote origin refs/heads/main
git ls-remote --tags origin 'v0.13.*'      # 存为 .tmp/release-publish-0.13.69/tags-before.txt
node -e "console.log(require('./package.json').version)"
git rev-parse -q --verify refs/tags/v0.13.69   # 本地无 tag
git ls-remote --tags origin 'refs/tags/v0.13.69'  # 远端无 tag（空输出）
```

输出要点：

```
## main...origin/main [ahead 1]
e5fdb24 release: v0.13.69 满员不挤在跑的子代理+块预览有界+卡住不重派+活跃父运行保活
ea168fc Merge pull request #55 from free6589/fix/retain-live-external-run-state

HEAD        e5fdb2444b5589a2026a050fc116aab047b36132
origin/main ea168fca05e232913df0c0edf5ce4e1b57285de3
dsh-grok-workflow 0.13.69
NO_LOCAL_TAG
（远端 v0.13.69：空，即不存在）
```

推送前远端 tag 快照共 **137 行**（`tags-before.txt`），其中 v0.13.68 锚点为：

```
a6b4b3f8ea0a2244688d9cf3a00ec3b0ee158a9a	refs/tags/v0.13.68
fbb4df00a1ce0165235fe5c906884a17b18e8cd4	refs/tags/v0.13.68^{}
```

工作树除 `.rsi/evidence/release-0.13.69/` 下若干未跟踪证据文件外无改动；这些不在 `lib/`，不影响 Release workflow 的 `git diff --exit-code -- lib/` 与「无未跟踪 lib」两步。

## 1. 打 annotated tag

命令：

```
git tag -a v0.13.69 -m "v0.13.69: 满员不挤在跑的子代理 + 块预览跨会话有界 + 已判 blocked 不再重复派发 + 缓存吃紧保住活跃父运行" HEAD
git cat-file -t v0.13.69
git rev-parse v0.13.69 v0.13.69^{} HEAD
git cat-file -p v0.13.69 | head -8
git show v0.13.69^{}:package.json | node -e ...   # 读该提交的 version
```

输出：

```
TAG_CREATE_EXIT=0
tag                                     ← cat-file -t，确认 annotated
17a02ee99eaedd2aa8b7377a77e0cb072d00ab7d   ← tag 对象
e5fdb2444b5589a2026a050fc116aab047b36132   ← peel 后
e5fdb2444b5589a2026a050fc116aab047b36132   ← HEAD

object e5fdb2444b5589a2026a050fc116aab047b36132
type commit
tag v0.13.69
tagger fish <…> 1795983992 +0800
v0.13.69: 满员不挤在跑的子代理 + 块预览跨会话有界 + 已判 blocked 不再重复派发 + 缓存吃紧保住活跃父运行

v0.13.69 提交内 package.json version = 0.13.69
```

判定：`v0.13.69` 是 annotated tag（`cat-file -t` = `tag`），peel 后 = `e5fdb24` = HEAD，该提交的 package.json version = `0.13.69`。

## 2. 推送（先 main，后 tag；均不带 --force）

第一条：

```
git push origin main
```

```
To https://github.com/free6589/dsh-grok-workflow.git
   ea168fc..e5fdb24  main -> main
PUSH_MAIN_EXIT=0
```

第二条：

```
git push origin v0.13.69
```

```
To https://github.com/free6589/dsh-grok-workflow.git
 * [new tag]         v0.13.69 -> v0.13.69
PUSH_TAG_EXIT=0
```

顺序理由：Release workflow 第一步就是 `git fetch origin main` + `git merge-base --is-ancestor HEAD origin/main`，tag 提交必须先已经在 main 上，否则这步直接失败。

推送后核对：

```
git ls-remote origin refs/heads/main
git ls-remote --tags origin 'refs/tags/v0.13.69*'
```

```
e5fdb2444b5589a2026a050fc116aab047b36132	refs/heads/main
17a02ee99eaedd2aa8b7377a77e0cb072d00ab7d	refs/tags/v0.13.69
e5fdb2444b5589a2026a050fc116aab047b36132	refs/tags/v0.13.69^{}
```

对照本地 `HEAD = e5fdb24`、`tag 对象 = 17a02ee`：远端 main 与本地 HEAD 一致，远端 tag 对象与本地一致。

## 3. Release run

命令：

```
gh run list --workflow=release.yml --limit 3 --json databaseId,headBranch,status,conclusion,createdAt,url
gh run view 46306540017 --json status,conclusion        # 轮询，间隔 15s
gh run view 46306540017 --json databaseId,headBranch,headSha,event,status,conclusion,createdAt,updatedAt,url
gh run view 46306540017 --json jobs
```

轮询记录：

```
04:27:05 poll1: in_progress
04:27:22 poll2: in_progress
04:27:38 poll3: in_progress
04:27:54 poll4: in_progress
04:28:10 poll5: in_progress
04:28:26 poll6: completed success
```

最终：

```
id=46306540017  branch=v0.13.69  sha=e5fdb2444b5589a2026a050fc116aab047b36132
event=push  status=completed  conclusion=success
created=2026-11-29T20:26:45Z  updated=2026-11-29T20:28:12Z
url=https://github.com/free6589/dsh-grok-workflow/actions/runs/46306540017

jobs:
Validate and publish v0.13.69 | completed | success
```

从 tag push 到 success 约 2 分钟，远在 20 分钟上界之内。`sha` 就是发布提交，说明 workflow 检出的正是我们打的 tag 指向的提交。

该 workflow 在这一个 job 里依次跑完了：`git fetch origin main` → `merge-base --is-ancestor` → `npm ci` → typecheck → lint → build → `git diff --exit-code -- lib/` → 无未跟踪 lib → `npm test` → `npm pack --dry-run` → 校验 tag↔package.json↔CHANGELOG（段内 ≥4 行）→ `npm pack` 产出唯一 tgz → `gh release create --verify-tag --latest`。整 job success 即代表以上每一步都通过。

## 4. Release 确认

命令：

```
gh release view v0.13.69 --json isDraft,isPrerelease,tagName,name,publishedAt,url,assets
gh release view v0.13.69 --json assets -q '.assets | length as $n | "count=\($n) names=\([.[].name]|join(","))"'
```

输出：

```json
{
  "isDraft": false,
  "isPrerelease": false,
  "tagName": "v0.13.69",
  "name": "Grok Workflow for DSH v0.13.69",
  "publishedAt": "2026-11-29T20:28:09Z",
  "url": "https://github.com/free6589/dsh-grok-workflow/releases/tag/v0.13.69",
  "assets": [
    {
      "name": "dsh-grok-workflow-0.13.69.tgz",
      "size": 1133677,
      "state": "uploaded",
      "contentType": "application/x-gtar",
      "digest": "sha256:a0c40275c2d6f146de1e7ab70269b76a564717fd4e383520da421a0ed9c88f0f",
      "createdAt": "2026-11-29T20:28:08Z",
      "url": "https://github.com/free6589/dsh-grok-workflow/releases/download/v0.13.69/dsh-grok-workflow-0.13.69.tgz"
    }
  ]
}
```

```
count=1 names=dsh-grok-workflow-0.13.69.tgz
```

判定：非 draft、非 prerelease、`publishedAt` 有值（`2026-11-29T20:28:09Z`），资产恰好 1 个且名为 `dsh-grok-workflow-0.13.69.tgz`。

## 5. 旧 tag 未动

推送后重取远端 tag 列表（`tags-after.txt`，139 行 = 推送前 137 行 + 新增 v0.13.69 的 2 行），剔除 v0.13.69 两行后与推送前快照逐字节比较：

```
git ls-remote --tags origin 'v0.13.*' > tags-after.txt
grep -v 'refs/tags/v0\.13\.69' tags-after.txt > tags-after-preexisting.txt
diff tags-before.txt tags-after-preexisting.txt
```

```
AFTER_LINES=139 BEFORE_LINES=137
（diff 无输出）
IDENTICAL: no pre-existing tag object changed
```

v0.13.68 在推送后仍是：

```
a6b4b3f8ea0a2244688d9cf3a00ec3b0ee158a9a	refs/tags/v0.13.68
fbb4df00a1ce0165235fe5c906884a17b18e8cd4	refs/tags/v0.13.68^{}
```

## 6. 收尾完整性复核（Release 创建之后再取一次）

```
git cat-file -t v0.13.69                → tag
git rev-parse v0.13.69 v0.13.69^{}      → 17a02ee99eaedd2aa8b7377a77e0cb072d00ab7d / e5fdb2444b5589a2026a050fc116aab047b36132
git ls-remote origin refs/heads/main 'refs/tags/v0.13.69*'
  e5fdb2444b5589a2026a050fc116aab047b36132	refs/heads/main
  17a02ee99eaedd2aa8b7377a77e0cb072d00ab7d	refs/tags/v0.13.69
  e5fdb2444b5589a2026a050fc116aab047b36132	refs/tags/v0.13.69^{}
gh release view v0.13.69 --json assets → count=1 names=dsh-grok-workflow-0.13.69.tgz
```

tag 对象、指向的提交、远端 main 三者在发布之后均未变化。

## 7. 红线遵守情况

- **未重打 / 未移动 tag**：run 首次即 success，全程只创建过一次 tag（`17a02ee`），其后 cat-file/rev-parse/ls-remote 三次复核对象不变。
- **未强推**：两条 push 命令都不含 `--force` / `--force-with-lease`，输出分别是 fast-forward（`ea168fc..e5fdb24`）和 `[new tag]`。
- **未 publish npm**：只执行了 `git push` 与 `gh release`（由 workflow 内部 `gh release create` 完成），无 `npm publish`。
- **未删分支、未动 main 历史**：main 由 `ea168fc` 前进到 `e5fdb24`，是非快进合并之外的纯线性追加，无 force。
- **未碰 #51/#56/#57**：本次只做 tag 与 push，未对任何 issue/PR 写操作。
- **未写密钥**：本文所有输出均为公开 ref/URL，tag 的 tagger 邮箱在采集时已被本地环境掩码，未落盘明文。

## 8. 失败处理预案（本次未触发）

若 run 失败，按约定只做三件事：记录失败 run 的 URL 与失败 job 名、保持 tag 不动、如实报告失败。**不重打 tag、不移动 tag、不强推**。本次 run 一次通过，该分支未进入。

## 附：产物

- 本次 run 的发布资产：`dsh-grok-workflow-0.13.69.tgz`（1,133,677 字节，sha256 `a0c4027…c88f0f`）
- 发布页：https://github.com/free6589/dsh-grok-workflow/releases/tag/v0.13.69
- 运行页：https://github.com/free6589/dsh-grok-workflow/actions/runs/46306540017
- 推送前后 tag 快照：`.tmp/release-publish-0.13.69/tags-before.txt`、`tags-after.txt`（临时对照，不提交）

## 9. 发布后独立复核（第二次执行，2026-11-30 04:33–04:36 +08:00）

发布完成后另起一轮，只读取、不写入远端，逐条重测验收项：

```
git status --short --branch
  → ## main...origin/main（无 ahead/behind）；未跟踪仅 .rsi/evidence/release-0.13.69/ 下证据文件

git rev-parse HEAD origin/main
  → 均为 e5fdb2444b5589a2026a050fc116aab047b36132

git cat-file -t v0.13.69            → tag
git rev-parse v0.13.69 'v0.13.69^{}' → 17a02ee99eaedd2aa8b7377a77e0cb072d00ab7d
                                       e5fdb2444b5589a2026a050fc116aab047b36132
git show 'v0.13.69^{}:package.json' | grep version → "version": "0.13.69"
git cat-file -p v0.13.69 → 首行 object e5fdb24、type commit、tag v0.13.69

git ls-remote origin refs/heads/main 'refs/tags/v0.13.69*'
  e5fdb2444b5589a2026a050fc116aab047b36132	refs/heads/main
  17a02ee99eaedd2aa8b7377a77e0cb072d00ab7d	refs/tags/v0.13.69
  e5fdb2444b5589a2026a050fc116aab047b36132	refs/tags/v0.13.69^{}
  LS_EXIT=0

gh run list --workflow=release.yml --limit 5
  → completed success  Release  v0.13.69  push  46306540017  1m27s  2026-11-29T20:26:45Z
    （v0.13.69 仅此一条 run）

gh run view 46306540017 --json status,conclusion,headSha,event,createdAt,updatedAt,url,jobs
  → conclusion=success  headBranch=v0.13.69  headSha=e5fdb24…
    created 2026-11-29T20:26:45Z  updated 2026-11-29T20:28:12Z（1m27s，≤20 分钟）
    唯一 job「Validate and publish v0.13.69」completed success；其 16 个有效步骤全 success，
    依次为 Set up / Check out the version tag / Fetch main branch / Verify tag commit is on main /
    Set up Node.js / Install dependencies / Typecheck / Lint / Build / Verify committed build artifacts /
    Verify no untracked build artifacts / Test / Check package file list /
    Verify tag, package version, and changelog / Package release artifact / Create GitHub Release

gh release view v0.13.69 --json isDraft,isPrerelease,publishedAt,assets,tagName,name,url
  → isDraft=false  isPrerelease=false  publishedAt=2026-11-29T20:28:09Z
    tagName=v0.13.69  name=Grok Workflow for DSH v0.13.69
    assets 长度 1：dsh-grok-workflow-0.13.69.tgz，1133677 字节，state=uploaded，
    digest=sha256:a0c40275…c88f0f，
    url=https://github.com/free6589/dsh-grok-workflow/releases/download/v0.13.69/dsh-grok-workflow-0.13.69.tgz
    RELEASE_EXIT=0

git ls-remote --tags origin 'v0.13.*' > /tmp/tags-now-<pid>.txt   → 139 行
grep -v v0.13.69 /tmp/tags-now-<pid>.txt | diff - .tmp/release-publish-0.13.69/tags-before.txt
  → 无差异输出，OLD_TAGS_IDENTICAL（推送前快照 137 行）
v0.13.68 → a6b4b3f8ea0a2244688d9cf3a00ec3b0ee158a9a / peel fbb4df00a1ce0165235fe5c906884a17b18e8cd4

git log --oneline -3 origin/main
  → e5fdb24 release: v0.13.69 …
    ea168fc Merge pull request #55 …
    11b8855 merge: bring origin/main (0.13.68) into fix/retain-live-external-run-state
git rev-parse e5fdb24^ → ea168fc…（纯线性追加，非强推）
```

对照结论：远端 main、远端 tag 对象、tag peel 三者与本地完全一致；tag 自创建后未再变动（对象仍为 `17a02ee`）；Release run 一次通过、无重跑；Release 非 draft/非 prerelease、资产恰一个；旧 tag 137 行逐字节未变。本轮未执行任何写操作（无 push、无 tag 操作、无 gh release 操作），失败预案分支未触发。
