# dsh-taskline v0.2 规格

> 取代 [spec-v0.1](spec-v0.1.md)。v0.1 的实现未发布（PR #29 关闭），不做兼容与迁移。
> 术语见 [GLOSSARY](../GLOSSARY.md)，决策见 [ADR](adr/)。
> 0.3.0 已由 [ADR 0022](adr/0022-timeline-owns-tasks-taskline-folds.md) 改写任务模型：任务归官方 Timeline 插件所有，taskline 只保留归属推导、折叠取回与纪律约束；本规格中的自建任务模型（`task_tree` / `task_tasks`、认领与拆分、控制请求等）已删除，折叠与取回部分仍然有效。

## Problem Statement

- DSH 原生压缩只看压力，不知道哪些消息属于哪项工作：折叠范围会切穿任务，任务之间的内容也没人管。
- bili 的模型驱动压缩与分层折叠很好用，但它的代理协议、ref 映射、写回对账对 DSH 来说适配面太大，无法可靠维护。
- 官方 timeline 的任务模型和交互是想要的形态，但它的任务与消息零关联，schema 全是 `strict`，挂不上边界。
- 任务的创建与关闭必须是显式的：自动生成或自动关闭的任务会让压缩建立在虚假的"已完成"之上。

## Solution

一个插件组合包，三个子包：

| 包 | 职责 |
|---|---|
| `dsh-taskline` | 组合包：bundle patch、装载顺序、挂载门闩 |
| `dsh-taskline-core` | 任务模型（timeline 核心子集）、会话投影、RPC、模型侧工具 `task_tree / task_tasks / task_read` |
| `dsh-taskline-engine` | 压缩引擎：继承 `BasicCompactionEngine` 接管压缩；单元规划、保护窗口、压缩提示、硬阈值兜底、溢出恢复、分层再折叠、取回；模型侧工具 `compress / recall` |
| `dsh-taskline-ui` | 右栏「任务 / 折叠」两页、输入区 dock、工具卡、设置 |

不再有 bili、bili-adapter、compactor。

## Implementation Decisions

### A. 产品边界

- 主件是归属与折叠：任务提供归属边界，间隙承接任务之外的内容，折叠按单元进行。
- 任务模型与交互复制 timeline 的核心子集（树/嵌套、状态、`done [完成数, 总数]`、note/details、分组进度），自维护；暂停/继续对齐 timeline 的工作控制（请求，由模型在安全节点落实，[ADR 0011](adr/0011-pause-and-continue-are-requests.md)）；报告、讨论不做。
- 与 Todo、plan、Timeline 并存，不注册它们的工具，不占用它们的界面语义。
- 子代理会话拿到同一套工具，各有自己的一棵树。

### B. 包与装载

- pnpm workspace；`@deepseek-ai/*` 走 peerDependencies，宿主提供；`engines.node >=24.9.0`，`engines.dsh >=0.2.2-0 <0.3.0` 在组合包与根 `package.json` 顶层。
- 组合包装载顺序：core → engine（宿主侧门闩与 hook）→ ui；preset 内的引擎由 hook 改名挂载（见 E）。
- 组合包 patch：
  - host 平面 `compaction-basic` 行：`config: { auto: false }`；
  - `preset-standard / preset-ptc / preset-minimal / preset-cordis` 行：`inject: [tasklineCompactionPolicy]`（排序门闩，由 engine 宿主侧入口常开提供；DSH 0.2.3 的这几行原本没有 inject 列表，升级时要复核）。
- 客户端 bundle 为 lazy-CJS（`window.__ModuleLoader__.load({ id, factory })`），宿主侧 ESM。

### C. 任务模型

```ts
type TaskStatus = 'pending' | 'active' | 'paused' | 'blocked' | 'done' | 'retired'

interface TaskRecord {
  id: string                 // t-1、t-1.1
  parentTaskId: string | null
  title: string
  description?: string
  status: TaskStatus
  done?: [number, number]
  note?: string
  details?: string
  inherited?: boolean
  start: Boundary            // 发起它的用户消息
  end?: Boundary             // 关闭它的调用所在位置
}

interface Boundary { atSeq: SessionSeq; anchorSeq: SessionSeq; messageId?: string }
```

- 事件（追加到 `plugin:taskline/event`）：`create / patch / close / reopen / fork / fold / recall / nudge / prune`。
- **只显式创建**：没有任何自动创建或自动归档任务。
- **单「已开始」根任务**：同一时间只能有一个根任务处于 `active / paused / blocked`。新建根任务默认立即开始；若已有根任务在开始中 → 拒绝并提示先关闭、改为子任务（`parentTaskId`）或以 `status: 'pending'` 规划。子任务只能在父任务未关闭时创建。
- **规划**：`status: 'pending'` 的任务是「已创建、未开始」，可以在一次调用里规划多个（含一个任务带 N 个待开始子任务）；它不占用单根名额、不拥有任何消息区间（起点在创建时只用于排序，不参与归属与折叠）。用 `task_tasks { id, status: 'active' }` 开始它：根任务要求当前没有已开始的根任务（先关闭上一个，保证不重叠），子任务要求父任务未关闭；开始时把起点改写为发起这一轮的用户消息，区间从真正开工处算起。
- **绝不自动关闭**：`done / retired` 只能由显式 `close` 产生。`reopen` 要求父任务未关闭。
 - **认领为进行中的任务**（2026-12-15）：`create` 带 `fromSeq` 不带 `toSeq` 时，任务立即开始、区间随工作延伸；它占用唯一开始名额，且起点必须早于所有已开始任务。关闭带备注：做了什么、定了什么、还剩什么——备注是任务的永久结论，变化时注入，也是摘要「结论与决策」的底稿。
- 嵌套深度 `nesting.maxDepth` 默认 2（拆分出的子任务占一层，子任务仍超限时还要再拆一层，[ADR 0021](docs/adr/0021-the-unit-is-the-task-and-is-never-cut.md)），范围 0–5，0 为不嵌套。
- 每个会话固定一棵树，由第一条 `create` 隐式建立；`task_tree` 不提供选树。
- 分叉：子会话首次加载时写一条 `fork`，把继承来的未关闭任务标 `inherited`。
- 归属：任务范围 `[start.anchorSeq, end.anchorSeq]`（按 surface 位置）；未关闭任务的范围到 surface 末尾。一条消息最多属于一个任务；不属于任何任务的消息属于间隙。嵌套子任务的范围在父任务范围内，不是间隙。
- 折叠状态按任务派生：`none / partial / full`，`partial` 带已折叠的段。

### D. 持久化

- 任务事件用 `@deepseek-ai/dsh-session-store` 的 `appendPluginRecord(session, 'plugin:taskline/event', payload)` 写入（log-only，不进 surface）；树由日志 fold，不存快照。
- 会话投影 `ctx.sessionProjections.register`，key `taskline`，wire 带 `tree / units / folds / recalls / nudges / prunes / pressure`；UI 用 `useProjection('taskline')`。
- RPC 通道 `/taskline`（owner-only）：UI 的 patch/close/reopen 与读压力；`request`（`{ action: 'start' | 'done' | 'pause' | 'resume' | 'blocked' | 'retire' | 'reopen', id }`）记一条控制请求并交给模型——运行中 `steer`、空闲 `followup`——由模型在安全节点用 task_tasks 落实：暂停且没有其它被要求的工作就结束本轮，继续则设为 active 接着做。两分钟内同任务的重复请求原样返回不再发；请求由任务状态落实（applied / missed / superseded），状态行在状态变化的那一步列出仍待处理的请求（直到它落实）（[ADR 0011](adr/0011-pause-and-continue-are-requests.md)）。
- 旧版记录（`op: rename / complete / compact / partial-compact` 等 v0.1 形状）一律忽略。
- 摘要释放是另一类记录：`plugin:taskline/release`（同样 log-only），由引擎注册的 DSH 消息投影读取（见 E）。
- **事件有效性以 surface 为准，不以日志为准**（[ADR 0005](adr/0005-event-validity-follows-the-surface.md)）：一条任务事件有效，当且仅当它所属的那一轮仍在 surface 上——节点原样在、被一对一改写（剪枝的工具结果）、或被 taskline 自己的折叠摘要（压缩 id 在折叠账本里）所代表。其它消失方式（回退插件的 `surfaceOp` 替换、截断、分支）表示该轮被撤销，其任务状态作废：不进任务树、注入、工具返回与引擎规划；事件不删，回退撤销后自然恢复。检查点被撤掉时，注入点名「这些单元的摘要已不在上下文里，需要时用 recall 取回」。

### E. 压缩引擎（接管）

**类**：`TasklineEngine extends BasicCompactionEngine`，`super(ctx, { ...config, auto: false })`。覆写：

- `compactIfNeeded(agent, trigger, signal)`
  - `pressure`（DSH 在 `agent/pre-step` 调用；任何一步都可能提示与折叠——触发链照搬 billion-context 的 `decideNudge`，[ADR 0015](adr/0015-triggers-follow-billion-context-decide-nudge.md)）：
    1. 读压力（`units/pressure.js` 的 `readPressure`，核心服务与引擎共用）：总量是校准后的表面加请求的工具表，即供应商为上一次请求计数的那个数（[ADR 0012](adr/0012-node-prices-follow-the-provider-count.md)）；`ratio` = 总量 ÷ 模型窗口（占比看模型窗口，bili #8153），`wallRatio` = 总量 ÷ 可用窗口（可用窗口 = 窗口减请求预留的输出，硬折叠用）。
    2. 判断顺序（`policy/decide.js` 的 `decideNudge`）：
       - 总量 ≥ 硬线（min(85% × 窗口, 95% × 可用窗口)）→ **硬折叠**（下条）；
       - 占用 ≥ 75%（≥ 95% 紧急语气）→ **压力带提醒**：绕过增长门与节奏，三层取体量最大的一层，体量 ≥ max(5000, 1% × 窗口)（`minPressureBenefitTokens`）才提醒；读数是估算级（最新一条 assistant 消息不带用量）时按幻影压力守卫最多等 2 步；
       - 占用 70%–75% → **升级带**：二级或三级体量 ≥ 一级门槛的一半（25k）就提醒较大的那层；
       - 增长 ≥ 22500 = max(20000, 45% × 50000) → **增长门**：一级可折量 ≥ 50000 → 一级；一级摘要合计 ≥ 75000 且大于一级可折量 → 二级蒸馏；二级摘要合计 ≥ 75000 且大于前两者 → 三级浓缩；块数量达 `tier2Trigger` / `tier3Trigger` 也触发（bili 现值等于关）；一级被判定「折不动」（提醒后那次折叠不到提醒体量的一半）时，体量达标的蒸馏层先发。同一层距上次提醒不足 22500 不重复；
       - 增长的参照是只下移的水位：挂着的提示取提示时的水位，否则取上次提示以来的最低点（`nudgeState.levelAfter`），成功折叠后清零重建；首次判定在占用 ≥ 45% 且可折量 ≥ 增长门时直接提醒（bili 的首次现成体量旁路）；
       - `nudgeModelDecided` 开启时，一级提醒先过一次 200 tokens 的旁路 JSON 问询（严格 `{"worthwhile": true}` 才提醒，走对话自己的缓存前缀）；
       - **提示**是效率提醒（bili 的 `renderNudgeText` 结构）：不报占用比例、压缩哲学一段、上下文构成行（system/工具/摘要/文本 + 自上次提示增量）、摘要规格或蒸馏/浓缩规则、可折单元从旧到新全列（id、标题、tokens、seq）、ONE call 提示。
    3. **总量 ≥ 硬线**（min(85% × 窗口, 95% × 可用窗口)）→ **不惜代价折叠**（[ADR 0009](adr/0009-past-the-hard-line-everything-folds.md)）：逐级兜底，每一级之前先量、已低于目标线就停。① 正常保护下引擎可折的单元（不低于 1200 tokens，跳过已记为「折不小」的区间）：一批装到「本次还需折掉的量」（`measure() − 目标线`，不低于 `fold.maxBatchTokens`），批的终点延伸到保护窗口（终点必须平衡）：区间内规划器提供的单元**并进批**（各自的 id、归属、区间、大小、分节保留），只够不上单元的小节点随批折、记为 `loose`，延伸不越过平衡终点之后的单元，也不越过没有单元覆盖的检查点；区间碰到的规划单元整块并入（起点随最靠前的并入单元前移），终点不切穿没并进批的单元；批自己的终点落在这样的单元里、又没有可用的平衡终点时，这一批等待（[ADR 0015](adr/0015-triggers-follow-billion-context-decide-nudge.md)）。豁免工具结果在保护窗口里时单独成批（[ADR 0007](adr/0007-fold-in-as-few-replacements-as-possible.md) 边界四）。② 工具结果裁剪器跑遍整个 surface（当前轮的也裁）——先裁剪再折叠：裁剪保留头尾、可取回、不花摘要请求，是损耗最小的一级。③ 折不小的区间不再发摘要请求，直接**截断**保留原文的前一半，记录标 `truncated: true`。④ 只保留窗口的 16%（原生引擎的 `retainRatio`）：保留段之前的全部内容成为 `forced-span` 单元——规划器提供的单元保留 id 与归属，其余内容归属到覆盖它的任务（没有任务时取首条消息摘录当标题），在工具配对边界按 10 万 tokens 切块——强制折叠，折不小的截断；**最新一轮的头部不参与**：宿主会在它们离开 surface 的下一步重新注入，折了不省，强制折叠的区间在头部之前结束、或在头部之后开始；只由裸检查点组成的区间没有东西可折；最后一个节点总是留下。⑤ 只保留最后 8 个节点（同④）。目标线：硬线；溢出时为 `min(硬线, 当前量 × 0.7)`。`measure` 与压力读取同一种计价（带请求头）。
    4. **硬线以下引擎不再自动折叠**（`autoFold` 与「下一轮再提醒」删除——bili 语义：上一条提示还在上下文里就不追加，折什么是模型的判断）：模型不理提醒时涨到硬线由引擎折。提示挂着时 `compress` 的「只收推荐集」限制同步删除（[ADR 0015](adr/0015-triggers-follow-billion-context-decide-nudge.md)）；`requireNudge` 开启时 `compress` 只能回应最近 20 个模型轮内出现过的提示（折叠成功不消耗信用）。
    5. **CCR**（[ADR 0019](adr/0019-tool-results-are-stored-on-arrival.md)，默认开）：硬线以下每步开头，≥ `ccr.minToolTokens`（4000）的纯文本工具结果到货即入库——表面原位替换为占位（工具名、tokens、首 96 字符、取回指针），原文留在日志，replace-once；排除 taskline 自家工具与 `protectedTools` / `ccr.excludeTools`。
- `context-overflow`：先把整个 surface 的大工具结果裁一遍（当前轮、最近一轮、开放任务的结果不保护），再走硬阈值那一级级兜底（目标线 `min(硬线, 当前量 × 0.7)`，至少折一个）。
- `compactNow(agent, signal, sourceCommandId)`（`/compact`）：在 `agent.runMaintenance` 里立即评估，把引擎可折的单元按队列顺序折掉、至少一个；正常保护下没有可折单元时，保留段（硬阈值第④级）照样折，请求一定被响应。事务参数同原生：`owner: null, stability: 'selected-span', sourceCommandId, flush`。
- `compactRegion(start, end, agent, signal)`：外部按位置折叠一个区间，事务参数 `owner: 'current-turn', stability: 'whole-surface'`。
- `summarize()`：不再调 `super.summarize`（它的八段指令是模块常量，换不掉），自己发这一次请求——结构照搬 DSH 的 `summarizeWithLlm`（重放前缀 + 最后一条指令，`purpose: 'compaction'`，只留文本块，再 `frameSummary`），最后一条指令换成摘要规格 + 单元标签，并沿用会话当前请求的 `reasoningEffort`（MiniMax-M4 拒绝不带思考的请求）。请求重放的是对话自己的前缀——系统头加表面上到区间末尾的全部消息，区间排在最后，指令里用区间第一条消息的开头指出起点，供应商整段走缓存；只有对话自己的路由才重放，专用摘要模型、溢出恢复、输出余量不够时只发区间（[ADR 0014](adr/0014-summary-requests-replay-through-the-span.md)）。引擎自动折叠、再折叠、模型摘要因此是同一种格式（[ADR 0006](adr/0006-engine-summaries-follow-the-taskline-spec.md)）。

**事务**：所有折叠都经 `compactSurfaceRegion(deps, session, start, end, agent, options, signal)`；`deps.summarize` 在引擎路径指向 `this.summarize`，在模型路径（`compress` 工具）是返回模型摘要的桩；事务本身不比较摘要与原文的长短（[ADR 0013](adr/0013-compress-conditions-follow-billion-context.md)）。**模型路径一段一次事务**：同一次 `compress` 里通过的单元按 surface 上是否相邻分段，相邻的合成一批、一次事务、一个检查点，每份摘要挂在各自单元标签下（`## <unitId> <标题>`），单元归属逐个保留；中间隔着规划器提供的另一个单元（没点名的）或没有单元覆盖的检查点就另起一段——批的区间是连续替换，不能把没写摘要的内容一起折掉。`fold.engineFillsGaps` 打开时，没点名的中间单元并进同一批、由引擎写它的分节，返回里逐单元标 `by` 并列出 `engineFolded`。一段整体失败（边界不平衡）不逐个重试，原因回给模型、单元仍可折——逐个重试等于每个单元各付一次尾巴重计费。记录按单元保存区间、大小（`tokens` / `afterTokens`）、写者（`by`）与分节文本，批的真实替换区间记在 `span`、没有单元覆盖的节点记在 `loose`；`recall` 先按单元自己的区间取，带查询且零命中时才扩大到 `span`（[ADR 0007](adr/0007-fold-in-as-few-replacements-as-possible.md)）。**引擎写的分节不比原文短的单元不折叠**：摘要先于事务写好，引擎分节正文不短于单元原文的单元留在原地、仍可折叠、不进记录，`compress` 把它列在 `skipped` 里并说明原因，它夹在中间时这批在它两侧分成两笔事务；模型写的摘要直接折，不与原文比长短。折叠前大小用同一种计价：节点按文本估算乘供应商的校准系数，摘要按文本估算乘同一个系数，清单与记录是同一把尺子（[ADR 0012](adr/0012-node-prices-follow-the-provider-count.md)）。折叠落定后 `compress` 追加一条释放记录（`plugin:taskline/release`），引擎注册的 DSH 消息投影把这次调用参数里已折叠单元的 `summary` 键去掉：上下文里每份摘要只留检查点那一份；不新增节点、不替换任何内容，日志里的原参数不动，卸载插件后会话照常打开（[ADR 0008](adr/0008-released-summaries-exist-once.md)）。事件形状保持 DSH 标准：`compaction/start → compaction/summary → user/message{op:'replace'} → compaction/end`。

**单元规划**（`planUnits(session)`，纯函数，输入 tree、surface、measurement、turn 边界、配置）：

1. 候选区域：已关闭的叶子任务；已关闭父任务范围减去子任务范围后的连续段；间隙（任务范围之外的消息）。已关闭的任务不论多小都是单元（记录与折叠页按它命名）；间隙要够最小单元（200 tokens），够不上的小节点随批折叠、记为 `loose`。
2. 保护区只有一级（[ADR 0017](adr/0017-protection-is-the-task-or-the-recent-zone.md)，2026-12-15 修订）：billion-context 的近期区——最近 `preserveRecentMessages`（3）条对话消息、且最近 `preserveRecentTokens`（5000）以内的消息也保护（取更宽）。`neverPreserveRecentTools`（默认 `recall, read, bash`）的工具结果不算消息、不算体量，区内可折。**绝对屏障**：会话第一条真实用户消息、`protectedTools` 工具的结果、`protectedLatestTools` 工具最新一次结果、命中 `protectedUserPatterns` 的用户消息——规划器在屏障处切开单元、断开蒸馏组；system 头永远保护。
3. 候选与保护窗口求差：单元结束位置在保护窗口内 → 不可折。尾部间隙只取保护窗口之前的部分。
   **一份计划**：`task_read` 列出的可折单元、压缩提示推荐的单元、`compress` 校验时对照的单元，来自同一个计划（核心服务的 `planOf`），引擎的提示不再自己另算一份。同一轮里先折了一段之后，剩下那段的名字会变（`t-1#12` → `t-1`），`compress` 也认 `<id>#<首个 seq>` 这个别名（`unitIndex`），提示里的旧名字照样能折。
  节点属于哪一轮按它的 seq 在日志里查（`turnLayout`），不假设表面顺序与 seq 一致：折叠之后宿主会把 system 行原位重新发出（一条 `replace`），表面第一个节点的 seq 就比后面所有节点都新，按递增顺序对齐会让前面各轮的节点全部失去轮次——开放任务的部分折叠、保护窗口的「当前轮」、裁剪的「最近一个已结束轮」都随之失效（无头回归 r25/r26 的 partial 场景）。替换出来的节点（检查点、原地裁剪的结果、重新发出的 system 行）的轮次取它替换掉的最新表面节点所在的轮，不是它写进日志时的轮：折叠落在表面中段，按日志算检查点成了开放轮的第一个节点，开放轮看起来有 45k、保护窗口回落到最近八条，同一次 `compress` 里正在折的单元换了名字（模型写好的摘要对不上，改由引擎写；200k 基准 r44 里 45 轮出现 7 次）。
4. 单元无上限：任务不论多大都是**一个**单元，关闭不检查大小，`compress` 不拒收（[ADR 0021](docs/adr/0021-the-unit-is-the-task-and-is-never-cut.md)，2026-12-15 修订——按语义划分交给模型、按边界划分交给引擎的自动切法撤销）。开放任务的**头部**是可折单元：起点到近期区之前的最后一个合法边界，终点轮次已结束；模型折它之前先把当前状态写进任务备注。引擎不把一个任务切成多个单元。
5. 不分段：一个已关闭任务是**一个**单元、一次替换、一份摘要；段 id 只来自重开任务的历史段（`t-5#12`，锚定重开事件）。`task_read({ unitId })` 返回该单元的轮清单（轮号、首尾 seq、tokens、消息数），供模型画拆分边界。
5b. 宿主会重新生成的行不进任何单元：system / developer 行、上下文贡献者的行（agent-instructions、runtime-context、skill-catalog，各几千 tokens）。插件的小快照（taskline 的 `snapshot`，几百字符）不值得为它切开任务，照常随任务折叠。它们离开 surface 的下一步就被重新注入，折了不省还要多付一次尾巴重计费（一次无头验证里，开放任务的部分折叠把第一轮的注入行折掉，宿主随即重新注入了约 12k tokens，请求只少了 330 tokens）。候选区间像绕开检查点一样绕开它们切开；切下来的碎片（注入行前面的那条请求、检查点后面的步骤标记）要够最小单元才算单元，只剩一块时它就是任务本身（id 不变）；taskline 的 `notice`（提示、侧边栏变更）是读一次就过的内容，照常随任务折叠。强制折叠（硬阈值阶梯第④⑤级）例外：不惜代价时区间可以盖住它们。
6. 蒸馏组（[ADR 0016](adr/0016-tiered-summaries-follow-billion-context.md)）：相邻检查点的一段，kind = `summary-group`，允许任务与间隙混组；中间只隔够不上单元的零头（关闭结果、创建调用）或 taskline 自己追加的行（提示、状态快照、控制请求）的摘要算相邻，绝对屏障断组。组带各层 `tiers` 与每层 `counts`；是否蒸馏只看各层门槛（[ADR 0015](adr/0015-triggers-follow-billion-context-decide-nudge.md)），不再按条数切块、没有体积下限。检查点的层级写在 `source.tier`（折叠时按批构成算出），蒸馏组由此算出各层摘要体量。
7. 未归属区间与任务同权：整段间隙是**一个**可折单元，不论大小；模型可选的出口——按工作拆成连续部分（`task_tasks({ splits })`，`gap-split` 事件），或认领成任务（`create` 带 fromSeq/toSeq 出生即关闭；只带 fromSeq 则认领为进行中的任务，占开始名额且起点必须早于所有已开始任务）；引擎校验连续覆盖与两端平衡。
8. 工具结果豁免：近期区与保护窗口内，`neverPreserveRecentTools` 清单里工具的大体积结果可以被折（bili 的引擎排气），其它内容仍保护。豁免的工具结果单元落在保护窗口内时，引擎把它单独成批（[ADR 0007](adr/0007-fold-in-as-few-replacements-as-possible.md) 边界四）。豁免的工具结果单元落在保护窗口内，引擎把它单独成批：和窗口之前的单元同批，一次替换就会从窗口之前跨过窗口本身，把窗口里的节点当 `loose` 节点吞掉。

单元 id：`t-<taskId>`、`t-<taskId>#<n>`（重开任务的历史段）、`gap-<startSeq>`、`fold-<n>`（蒸馏组）、`tool-<seq>`（工具结果豁免）、`forced-<seq>`（保留段之前的强制折叠）、`ccr-<seq>`（入库的工具结果）。旧名字按 seq 兜底解析到当前持有它的单元。

**挂载**（engine 宿主侧入口，常开）：
- `ctx.on('internal/config', hook, { global: true })`：递归遍历 resolved config 的 `plugins`（含 group 行的 `config` 数组），把 `name === '@deepseek-ai/dsh-compaction-basic'` 的行改为 `name: 'dsh-taskline-engine'`。
- `ctx.reflect.provide('tasklineCompactionPolicy', { owner: 'dsh-taskline' })`：门闩服务，保证 hook 先于 preset 解析注册。
- preset 内的引擎实例通过 `dsh-taskline-core` 的纯函数读取任务事件与设置（模块级共享，不跨 realm 取服务）。

### F. 取回

- `recall({ unitId?, query? })`：
  - 从会话日志按单元的 seq 范围读原文（`snapshotEvents`），取 `user / assistant / tool` 文本；assistant 的工具调用以「工具名 + 参数 JSON」进语料（跑过的命令可搜）；注入的行（`source.kind` 不是 `user` 的 user 消息：taskline 状态、时间、运行时上下文、技能目录）和 taskline 读工具（`task_tree / task_tasks / task_read`）的结果（只是状态的 JSON 回显）不进语料；段落排序：命中的不同词数多的在前，其次命中数，模型自己的话与工具调用参数排在工具结果之前；
  - 带 `unitId` 与 `query`：按行/段落切分，完全相同的段落只出现一次，取命中片段（每段 ≤ 600 字，最多 8 段，按命中数排序，同命中数短段在前）；
  - 只带 `unitId`：整单元原文，按 `recall.maxTokens`（默认 8k）分页，返回带 `offset` / `nextOffset`，把 `nextOffset` 作为 `offset` 传回即续读（一份被裁剪的大文件不会因为超过上限而拿不到）；
  - 只带 `query`：跨所有已折叠单元搜索（含被回退作废的折叠），单元按命中的不同词数、再按命中数排序（同分从旧到新），每页 8 个，`offset` 翻页；返回命中的 `unitId`、标题、seq 范围与每单元 ≤ 2 段，不取回任何单元——先定位再取回；
  - 命中的原文作为 `recall` 工具的结果返回（`{ unitId, passages: [{ seq, role, text }], chars }`），由宿主追加为 tool/result——天然排在工具调用之后；不替换、不恢复；写一条 `recall` 事件。曾在调用中直接追加 `user/message`，那一行落在 assistant 的工具调用与工具结果之间，Anthropic 格式的端点（MiniMax 的 `/anthropic`）此后每个请求都报 2013「tool call result does not follow tool call」，所以改为工具结果。
- 取回内容是普通上下文，随所在区域一起折叠；UI 在「折叠」页显示为「取回」记录。
- CCR 入库的工具结果是可取回的单元：`recall({ unitId: 'ccr-<seq>', query })` 或 `taskline_retrieve({ unitId, offset? })` 从日志里的原结果取回；只带 `query` 的跨单元搜索把它们并入语料。占位符写明了这个 unitId。硬线阶梯裁剪过的结果同样按 `pruned-<seq>` 取回。

### G. 工具面（模型与子代理同一套）

| 工具 | 参数 | 说明 |
|---|---|---|
| `task_tree` | `{ title?, description? }` | 读取本会话的树；不存在时创建 |
| `task_tasks` | `{ patches: [...], splits?: [{ id, parts: [{ title, fromSeq, toSeq, description?, note?, details? }] }] }` | 批量创建/修改；无 `id` 为创建；`status → done/retired` 即关闭；`reopen` 由 `status` 从关闭态改回未关闭表达；`splits` 把超限任务拆成连续子任务（[ADR 0021](docs/adr/0021-the-unit-is-the-task-and-is-never-cut.md)） |
| `task_read` | `{ unitId? }` | 树、可折单元（含字符数与超限任务）、最近 20 条折叠记录、取回与提示记录、压力；带 `unitId` 返回该单元的轮清单 |
| `compress` | `{ units: [{ unitId, summary }] }` | 模型写摘要折叠。四条校验（[ADR 0018](adr/0018-settings-share-billion-context-names-and-defaults.md)）：每个单元可折（蒸馏组亦可）；一次调用被折单元合计 ≥ `minCompressRangeChars`（5000 字符）；摘要 50–20,000 字；整批原子——任一条不过，这次调用什么都不折，全部单元随 `rejected` 带原因返回（不可折：未关闭、在保护窗口/屏障内、不存在）。不比较摘要与原文的长短，不按比例，不设每个单元的上限。一段整体失败（边界不平衡）的单元进 `skipped` 带原因；成功的每个单元带 `ratio`；摘要按摘要规格，蒸馏组按蒸馏/浓缩规则 |
| `recall` | `{ unitId?, query? }` | 见 F；只带 `query` 是跨单元搜索 |
| `taskline_retrieve` | `{ unitId, offset? }` | CCR 入库结果的原文按页返回（`ccr.retrieveInlineTokens` 以上分页） |
| `taskline_retire` | `{ unitId }` | 把一个检查点替换为一行取回指针（`compress.blockOps` 开启时注册） |
| `taskline_rewrite` | `{ unitId, summary }` | 原地重写一个检查点的摘要，保留标题行（`compress.blockOps` 开启时注册） |

- 模型没收到提示也可以 `compress`，只要单元可折；折什么是模型的判断（提示挂着时的推荐集限制已删，[ADR 0015](adr/0015-triggers-follow-billion-context-decide-nudge.md)）。`requireNudge` 开启时只能回应最近 20 个模型轮内的提示。成功回执按 `postComPressTail` 列出剩余可折单元（每个提醒周期一次）。
- 摘要要求（四处一致：`compress` 描述、压缩提示、系统提示词、引擎摘要指令，共用 `host/i18n.js` 的 `summarySpec`）：首行单元标题；四段——用户要求 / 关键事实 / 结论与决策 / 未完事项，每段密集要点。数字带单位、报错码、主机与服务名、配置项、路径、命令、签名原样保留，并写明是怎么确认的；决策带理由；已执行的操作与仅是建议的分开写；未完事项明确列出，没有写「无」。**详细度靠必写清单保证，不靠比例**：关键事实必写带行号的路径、命令与配置值、报错与修复、怎么验证的；结论与决策必写每个决定及理由、用户在这一段的纠正 / 偏好 / 约束；未完事项必写要求了没做完的、等用户拍板的问题、下一步。篇幅跟着要记的内容走，不算单元的比例（[ADR 0006](adr/0006-engine-summaries-follow-the-taskline-spec.md)）：每一行都要有存在的理由，一个单元通常 150–800 tokens；长度只由 50 字与 20,000 字兜底（`summary/size.js`，[ADR 0013](adr/0013-compress-conditions-follow-billion-context.md)），没有要记的内容时一两句写清读了什么、有没有结论即可；没有任何摘要因为「不到原文的某个比例」或「比原文长」被拒绝。定位：假设读者几个月后只看这段摘要、没有原文。

### H. UI

- 右栏 tab（`sidebarRightTabs.register` + `sidebar.right.pane.tab`）两页：「任务」「折叠」。
  - 任务页：timeline 式树（分组折叠、状态、分段进度 `done/active/pending/blocked`、优先级不做）；行内折叠徽标「已折叠 x → y」/「部分折叠 N 段」，点开看摘要；操作：开始（规划任务）、完成、暂停/继续、受阻、终止、重开都是控制请求，按钮按任务当前状态显示、与宿主的校验同一条规则（已暂停或受阻只给「继续」，已受阻不再给「受阻」），等待模型落实期间显示「等待「完成」确认 · 智能体完成当前步骤后处理」，状态按钮不再可点，投递未确认时写明模型下一步仍会看到；编辑 note/details 直接写入。
   - 折叠页：折叠记录按任务拆分——一次折叠涉及多个任务时，每个任务下显示它自己的单元、各自的大小与分节；记录级信息（替换区间 `span`、`loose` 节点、**重计费**——这次折叠让下一个请求多发送的未命中 tokens）随行显示；截断过的单元标「已截断」，二三级记录带 `T2` / `T3` 徽标，任务详情在折叠状态旁显示「已并入上层摘要」；与取回记录、裁剪记录（`pruned-<seq>`、所属任务、工具名、裁剪前后字符数）一起按时间倒序。
- 间隙不进任务树，只在折叠页显示为「未归属对话」。
- 输入区 dock（`conversation.input.dock`，order 30）：当前任务、进度、可折单元数。
- 聊天：折叠由 DSH 渲染为压缩节点（不带 `sourceCommandId`），`/compact` 为命令卡；压缩提示与状态注入显示为「上下文注入 · taskline」。
- 工具卡（`tool.call.toolview`）key：`task_tree / task_tasks / task_read / compress / recall / taskline_retrieve / taskline_retire / taskline_rewrite`；默认折叠，显示任务标题，不显示 id。
- 样式只用 `--dsw-*` token，不出现 emoji。
- 设置：`plugins.bundle.config`（key = `dsh-taskline`），写回走 DSH settings 服务（`configForms.get('taskline').mutate`）。

### I. 配置

| 键 | 默认 | 说明 |
|---|---|---|
| `compress.maxContextLimit` | 0.75 | 占用 ≥ 此比例立即提醒（压力带，分母是模型窗口） |
| `compress.escalationThresholdPercent` | 0.70 | 升级带下沿 |
| `compress.emergencyThresholdPercent` | 0.95 | 紧急提醒 |
| `compress.nudgeGrowthTokens` | 50000 | 增长门，固定 token 数，不随窗口缩放 |
| `compress.tierNudgeTokens` | `{t1:0,t2:0,t3:0}` | 各层体量门槛；0 = 派生（t1 = 增长门，t2/t3 = ×1.5） |
| `compress.tiers` | true | 三层摘要开关，关掉只剩一级 |
| `compress.tier2Trigger` / `tier3Trigger` | 1000 / 2000 | 按块数量触发（bili 现值等于关） |
| `compress.minPressureBenefitTokens` | 0 | 压力带需要的最小可折量；0 = max(5000, 1% × 窗口)，填 1 = 不设下限 |
| `compress.requireUsageSampleForPressure` | true | 幻影压力守卫 |
| `compress.maxEstimateHoldRounds` | 2 | 守卫最多等的步数 |
| `compress.nudgeModelDecided` / `nudgeDecisionMaxTokens` | false / 200 | 一级提醒先问模型是否划算 |
| `compress.requireNudge` | false | 没有提示信用时拒绝 compress（20 个模型轮窗口） |
| `compress.postComPressTail` | false | 成功回执列出剩余可折单元 |
| `compress.preserveRecentMessages` / `preserveRecentTokens` | 3 / 5000 | 近期区 |
| `compress.protectedUserPatterns` | [] | 用户文本里命中就不折的字面子串 |
| `compress.protectedTools` / `protectedLatestTools` | [] | 结果永不折的工具 / 只保最新一次的工具 |
| `compress.neverPreserveRecentTools` | `[recall, read, bash]` | 结果不算在近期区里的工具（可折） |
| `compress.minCompressRangeChars` | 5000 | 一次折叠的最小字符数 |
| `compress.minSummaryLength` / `maxSummaryLength` | 50 / 20000 | 摘要长度 |
| `compress.hardRatio` | 0.85 | 硬折叠比例（分母 = min(窗口, 0.95 × 可用窗口) 对应的线） |
| `compress.blockOps` | false | 注册 taskline_retire / taskline_rewrite |
| `compress.ccr` | `{enabled:true, minToolTokens:4000, maxHeadChars:96, retrieveInlineTokens:4000, excludeTools:[]}` | 工具结果到货即入库 |
| `compress.absorb` | `{enabled:false, minToolTokens:4000, contextThresholdPct:0, excludeTools:[]}` | 即时蒸馏（默认关） |
 | ~~`fold.maxUnitChars`~~ | — | 已删除（2026-12-15）：单元上限不再参与任何判定；shrink 停止入库的目标大小固定 40000 字 |
| `fold.maxBatchTokens` | 100000 | 2000–500000 整数 |
| `fold.engineFillsGaps` | false | compress 没点名的中间单元由引擎补写 |
| `recall.maxTokens` | 8000 | 500–50000 整数 |
| `nesting.maxDepth` | 2 | 0–5 整数（0 = 不嵌套；2 = 拆分子任务还能再拆一层） |
| `state.everyTurn` | false | 任务状态行每轮开头注入（评审 #77） |

- 内部常量不暴露：蒸馏门槛的派生乘数（1.5）、增长有效下限（max(20000, 45% × 增长门)）、升级带余量（5%）、首次现成体量的 45%、硬线的 95% 可用墙封顶、硬线阶梯的保留比例（16%）、一级折不动的收割比（0.5）、最小收益的 1% 与 5000 下限、提示信用窗口（20 个模型轮）、晋升轮数（5）。
- schemastery 声明，字段 `.volatile()`；越界返回可读错误。

### J. 兼容与升级

- 目标 DSH 0.2.3-alpha.4：`appendPluginRecord` / `pluginRecordOf` 自 alpha.4 起在 `@deepseek-ai/dsh-session-store`（`@deepseek-ai/dsh-session` 只剩库与 `/types`）。`engines.dsh` 锁 `>=0.2.3-alpha.4 <0.3.0`：低于 alpha.4 的宿主在组合阶段就被拒绝（安装与激活同样被拦）。
- `internal/config` hook 与 preset 的 `inject` 覆盖依赖 cordis/loader 内部行为：每次 DSH 升级先跑 headless 验收（挂载生效、`/compact` 走 taskline、原生自动路径未注册），再人工 web 冒烟。
- `appendPluginRecord` 为 experimental API，同上处理。

### K. 已知限制

- 任务边界按消息锚点。同一轮里先关闭 A 再新建/开始 B（无论分几次调用还是在同一次调用里），B 的起点是 A 的结束位置之后的第一个 surface 节点：批内后面的补丁看得到前面的关闭（`planPatches` 把批内最近一次关闭的终点作为后续根任务起点的下限），不会退回到本轮用户消息而吞进 A 的工作。
- 折叠摘要不可恢复为原文，只能取回（`recall` 返回原文）。
- 不做跨会话的任务视图；不做旧记录迁移。

## Testing Decisions

- 纯函数单测：事件 fold 与硬规则（单已开始根任务、规划与开始、绝不自动关闭、分叉继承）、`planUnits`（两级保护回退、绝对屏障、近期区、蒸馏组分层）、`decideNudge`（压力带/升级带/增长门/守卫/折不动的判定表）、`recall` 片段选择、`compress` 校验（按字符）、CCR 入库与去重。
- 引擎单测：`compactIfNeeded` 三条路径的触发条件与顺序（stub `compactSurfaceRegion`）、`/compact` 行为、`summarize` 覆写的输入形状、`internal/config` hook 的改名与未命中行为。
- surface 单测：surface 模型复刻宿主 fold（append / replace / 遮蔽）；被回退的轮次的事件作废且释放根任务名额；taskline 检查点代表其内容、外来检查点不代表；一对一改写仍算在；再折叠沿链代表；检查点被撤掉时折叠进 `undoneFolds`；投影 wire 只含有效事件且视图不变时保持同一引用。
- headless 验收：隔离 `DSH_HOME` 启动，确认 preset 内 `compaction` 服务由 taskline 提供、原生自动路径未注册、`/compact` 走 taskline。
- 真实 web 验收（截图为准）：任务创建/关闭/重开；增量门的压缩提示出现在「上下文注入」；模型调用 `compress` 后的压缩节点与折叠记录；`/compact` 命令卡；`recall` 返回原文与「取回」记录；单元的字符上限、拆分出的子任务，以及关闭超限任务被拒时的指引。
