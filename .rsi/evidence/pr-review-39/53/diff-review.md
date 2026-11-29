# PR #53 diff 审查

- head：`bd852a6465bca84130f8bf56233ff4c686547bad`
- base：`55ea5e1fd9fc3d93cacf15270ce224eba2e62c0e`
- 净 diff：10 文件，+59 / −4（`logs/diff-stat.txt`、`pr53.diff`）
- 审查时刻：2026-11-30T01:39–01:46 +08:00；本文中的行号均在 head worktree 内逐条核对过
- 4 个提交（`git log 55ea5e1..bd852a6`）：

  | 提交 | 说明 |
  | --- | --- |
  | `aca8af6` | fix(block-intake): cap retained previews across sessions |
  | `8c1930e` | ci: generate matching block preview build artifacts |
  | `cfc6780` | build: regenerate block preview artifacts |
  | `bd852a6` | chore(ci): remove temporary generated-build workflow |

  `.github/` 在分支内先加后删（`8c1930e` 加、`bd852a6` 删），净 diff 为空
  （`git diff --name-status 55ea5e1..bd852a6 -- .github/` 无输出）。

## 1. 改动文件清单

| 类别 | 文件 | 行数 | 说明 |
| --- | --- | --- | --- |
| 源码 | `src/block/types.ts` | +2 | 新增 `previewsTotal: 256` 常量 |
| 源码 | `src/block/preview.ts` | +19 | 新增 `evictOldestGlobally()` 并在 `previews.set()` 之后调用 |
| 测试 | `test/block-preview.spec.ts` | +10 | 新增「跨会话总数超过上限时淘汰全局最旧项」用例 |
| 产物 | `lib/block/preview.js` / `.js.map` / `.d.ts.map` | +20 / ±1 / ±1 | `src/block/preview.ts` 的构建产物 |
| 产物 | `lib/block/types.js` / `.js.map` / `.d.ts` / `.d.ts.map` | +2 / ±1 / +2 / ±1 | `src/block/types.ts` 的构建产物 |

> 口径更正：任务上下文写「6 个 `lib/` 产物、实质改动 4 个」，实测净 diff 是
> **7 个 `lib/` 产物 + 3 个净实质文件**（2 个 `src/` + 1 个 `test/`），合计 10。
> 任务里的「第 4 个实质改动」应为 `.github/workflows/temporary-build-handoff.yml`：它在
> 分支内先加后删（`8c1930e` 加、`bd852a6` 删），净 diff 为零，故不计入 10 个净改动文件。
> 以 `git diff --name-status 55ea5e1..bd852a6` 为准（`pr53.diff` 里 `diff --git` 恰 10 处）。

### 1.1 四个候选实质文件的覆盖情况

任务口径说「4 个实质改动文件（src 与 test）」。逐个核对如下：

| 文件 | 是否在净 diff 内 | 审查位置 |
| --- | --- | --- |
| `src/block/types.ts` | 是（+2） | §2.1 |
| `src/block/preview.ts` | 是（+19） | §2.2、§3 |
| `test/block-preview.spec.ts` | 是（+10） | §2.3 |
| `.github/workflows/temporary-build-handoff.yml` | 否（`8c1930e` 加、`bd852a6` 删，净零；`git diff --name-status … -- .github/` 无输出） | 本节说明 |

即净 diff 里 src 与 test 的实质改动只有 3 个文件，第 4 个是分支内自生自灭的临时 workflow；
两者合计仍与「10 文件 / +59 −4」对得上。

## 2. 逐处意图

### 2.1 `src/block/types.ts:44` — 新增进程级上限

```ts
/** Previews retained across all sessions; expired entries stay until capacity eviction. */
previewsTotal: 256,
```

`BLOCK_INTAKE_LIMITS` 原先只有 `previewsPerSession: 20`（`src/block/types.ts:46`）；`previewTtlMs`
是 `600_000`（`:42`）。模块级 `previews` Map 是进程级单例（`src/block/preview.ts:157` 注释即
「insertion order is oldest-first」），原逻辑只有会话内淘汰，长期存活的 profile 服务过大量会话
后这张表只增不减。新增总上限把 Map 大小钳在 256。注释同时写明「过期条目保留到容量淘汰」——
即不主动清过期项。

### 2.2 `src/block/preview.ts:447–456` — 淘汰函数

```ts
function evictOldestGlobally(): void {
  const excess = previews.size - BLOCK_INTAKE_LIMITS.previewsTotal
  if (excess <= 0) return
  const oldest = previews.keys()
  for (let index = 0; index < excess; index += 1) {
    const next = oldest.next()
    if (next.done) break
    previews.delete(next.value)
  }
}
```

按 Map 插入序从头删 `excess` 条，即淘汰最早创建的预览。全仓库只有 `src/block/preview.ts:491`
一处 `previews.set`，且紧随其后 `:492` `evictOldest(sessionId)`、`:493` `evictOldestGlobally()`，
所以每次插入后 `previews.size ≤ 256` 恒成立；刚建的条目排在末尾，不可能被自己这次调用淘汰。
文件里另有 `:437`（会话内淘汰）与 `:454`（本函数）两处 `previews.delete`，都不改变插入序。

### 2.3 `test/block-preview.spec.ts:312` — 新增用例

```ts
it(`跨会话预览总数超过 ${BLOCK_INTAKE_LIMITS.previewsTotal} 时，淘汰全局最旧项`, () => {
  const ids: string[] = []
  for (let index = 0; index < BLOCK_INTAKE_LIMITS.previewsTotal + 1; index += 1) {
    ids.push(previewBlocks(previewInput({ sessionId: `session-${index}` })).previewId)
  }
  expect(previewById(ids[0] ?? '')).toBeUndefined()
  expect(previewById(ids[1] ?? '')).toBeDefined()
  expect(previewById(ids.at(-1) ?? '')).toBeDefined()
})
```

每会话一条、共插 257 条，断言第 1 条被淘汰、第 2 条与最后一条存活——直接钉住「全局最旧先走」。

## 3. 语义与安全审查

### 3.1 进程级上限会不会误伤另一会话仍在使用的活跃预览？

**会，但这是这个上限的既定代价。** `evictOldestGlobally()` 只看插入序，不看 `expiresAtMs`、
也不看会话归属：只要有 256 条更晚创建的预览，任一更早创建的预览——包括另一会话仍在 10 分钟
有效期内的——都会先被淘汰。触发条件是需要同时保留 256 条预览（单会话上限 20，约合 13 个会话
各自压满，或任意组合凑满 256）。后果是那次 `start` 报 `not-found` 而不是 `preview-expired`，
恢复路径是重新出单（见 3.3），不产生写坏的数据、也不放大审批面（见 3.2）。代码注释
`src/block/preview.ts:440–446` 已把这一取舍写明。

### 3.2 `preview-expired` 语义是否保持？

**保持。** 过期条目不会被主动清除，只有容量淘汰才会移走它们；在被淘汰之前，`startBlock` 仍按
`nowMs >= preview.expiresAtMs` 报 `preview-expired`（`src/block/preview.ts:582`–`583`）。
一旦因全局上限被淘汰，则退化为 `not-found`——这正与 `src/block/preview.ts:443`–`445` 注释所述
一致（「the oldest retained preview is the one sacrificed and a later start reports
`not-found`」）。错误码表未变。

### 3.3 淘汰后的 `not-found` 会不会被一句旧「确认」冒充？

**不会。** `startBlock` 的校验顺序是：幂等复用 → 存在性（`not-found`，
`src/block/preview.ts:578`–`581`）→ 过期（`preview-expired`，`:582`–`583`）→ splitHash →
逐字引用（`approval-required`，`:591`–`593`）→ `approved === true`。预览被淘汰后
`previews.get(previewId)` 为 `undefined`，在存在性一步直接抛错，走不到引用比对。另外存在性检查
同时比对 `preview.sessionId !== sessionId`，跨会话也不能拿别人的预览开工。失败朝安全一侧倒。

## 4. `lib/` 产物与源码一致性

`npm run verify:lib` 在 head worktree 内跑出：

```
client bundle assembled: 479845 bytes → src/client/index.js
client bundle: 488449 bytes → lib/client.js
lib/ at bd852a6 is the build of src/ at bd852a6 (357 files, byte-identical)
```

退出 0（`logs/verify-lib.log`）。逐点核对生成物确实包含本次改动：

- `lib/block/types.js:42` → `previewsTotal: 256,`
- `lib/block/types.d.ts:42` → `readonly previewsTotal: 256;`
- `lib/block/preview.js:345` → `function evictOldestGlobally() {`
- `lib/block/preview.js:390` → `previews.set(previewId, stored);`
- `lib/block/preview.js:392` → `evictOldestGlobally();`

即 7 个 `lib/` 文件是 2 个 `src/` 文件的真实构建产物，无手改、无漂移。

## 5. 已知局限（不阻断，见 `verdict.md` 建议）

1. **文档未提全局上限。** `docs/ARCHITECTURE.md:502` 仍写「remembers it in memory for
   `previewTtlMs`（ten minutes）」，读起来像「十分钟内一定还在」；实际已是「最多十分钟，且总量
   在 256 以内」。PR 未改文档。
2. **跨会话组合缺测。** 新增用例（`test/block-preview.spec.ts:312`）只覆盖「一会话一条、插到
   257 条」；`test/block-preview.spec.ts:322` 的「一个会话的淘汰不影响另一个会话的预览」只插
   21 条（`previewsPerSession + 1`），压不到 256 的全局上限。「会话 A 有一条有效预览 + 其余
   会话灌满 256 条后 A 是否仍在」这个组合没有用例——也就是说「跨会话全局预览上限 + 他会话活跃
   预览存活」这一行为没有被任何用例锁住。
3. **两个上限无关系约束。** 没有任何断言保证 `previewsTotal ≥ previewsPerSession`
   （`src/block/types.ts:44` 与 `:46`）；将来谁把总数调到 20 以下，「每会话 20 条」的承诺会
   静默失效且无测试变红。
4. **负控红因可读性。** 新用例标题插值 `BLOCK_INTAKE_LIMITS.previewsTotal`；base 上该常量
   不存在，插值成 `undefined`，循环上界 `NaN` 直接不执行，负控因此以「常量缺失」而非「内存
   未受限」的形态变红（`logs/spec-negctrl-base.log`）。红绿成立，但红的原因看着容易误读。
