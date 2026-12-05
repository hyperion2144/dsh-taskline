# dsh-taskline v0.2 规格

> 取代 [spec-v0.1](spec-v0.1.md)。v0.1 的实现未发布（PR #29 关闭），不做兼容与迁移。
> 术语见 [GLOSSARY](../GLOSSARY.md)，决策见 [ADR](adr/)。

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
- 任务模型与交互复制 timeline 的核心子集（树/嵌套、状态、`done [完成数, 总数]`、note/details、分组进度），自维护；报告、讨论、暂停控制后续再加。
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

- 事件（追加到 `plugin:taskline/event`）：`create / patch / close / reopen / fork / fold / recall`。
- **只显式创建**：没有任何自动创建或自动归档任务。
- **单「已开始」根任务**：同一时间只能有一个根任务处于 `active / paused / blocked`。新建根任务默认立即开始；若已有根任务在开始中 → 拒绝并提示先关闭、改为子任务（`parentTaskId`）或以 `status: 'pending'` 规划。子任务只能在父任务未关闭时创建。
- **规划**：`status: 'pending'` 的任务是「已创建、未开始」，可以在一次调用里规划多个（含一个任务带 N 个待开始子任务）；它不占用单根名额、不拥有任何消息区间（起点在创建时只用于排序，不参与归属与折叠）。用 `task_tasks { id, status: 'active' }` 开始它：根任务要求当前没有已开始的根任务（先关闭上一个，保证不重叠），子任务要求父任务未关闭；开始时把起点改写为发起这一轮的用户消息，区间从真正开工处算起。
- **绝不自动关闭**：`done / retired` 只能由显式 `close` 产生。`reopen` 要求父任务未关闭。
- 嵌套深度 `nesting.maxDepth` 默认 0（关闭），范围 0–5。
- 每个会话固定一棵树，由第一条 `create` 隐式建立；`task_tree` 不提供选树。
- 分叉：子会话首次加载时写一条 `fork`，把继承来的未关闭任务标 `inherited`。
- 归属：任务范围 `[start.anchorSeq, end.anchorSeq]`（按 surface 位置）；未关闭任务的范围到 surface 末尾。一条消息最多属于一个任务；不属于任何任务的消息属于间隙。嵌套子任务的范围在父任务范围内，不是间隙。
- 折叠状态按任务派生：`none / partial / full`，`partial` 带已折叠的段。

### D. 持久化

- 任务事件用 `appendPluginRecord(session, 'plugin:taskline/event', payload)` 写入（log-only，不进 surface）；树由日志 fold，不存快照。
- 会话投影 `ctx.sessionProjections.register`，key `taskline`，wire 带 `tree / units / folds / recalls / pressure`；UI 用 `useProjection('taskline')`。
- RPC 通道 `/taskline`（owner-only）：UI 的 patch/close/reopen 与读压力。
- 旧版记录（`op: rename / complete / compact / partial-compact` 等 v0.1 形状）一律忽略。
- **事件有效性以 surface 为准，不以日志为准**（[ADR 0005](adr/0005-event-validity-follows-the-surface.md)）：一条任务事件有效，当且仅当它所属的那一轮仍在 surface 上——节点原样在、被一对一改写（剪枝的工具结果）、或被 taskline 自己的折叠摘要（压缩 id 在折叠账本里）所代表。其它消失方式（回退插件的 `surfaceOp` 替换、截断、分支）表示该轮被撤销，其任务状态作废：不进任务树、注入、工具返回与引擎规划；事件不删，回退撤销后自然恢复。检查点被撤掉时，注入点名「这些单元的摘要已不在上下文里，需要时用 recall 取回」。

### E. 压缩引擎（接管）

**类**：`TasklineEngine extends BasicCompactionEngine`，`super(ctx, { ...config, auto: false })`。覆写：

- `compactIfNeeded(agent, trigger, signal)`
  - `pressure`（DSH 在 `agent/pre-step` 调用）：
    1. 读压力：`tokenMeter.measure(session, header).totalTokens` 与 `llm.resolveModelInfo(provider, model).context.contextWindow`（与原生一致）。
    2. 压力 ≥ 硬阈值 → 自动折叠：从最旧的可折单元起，用引擎摘要折到软阈值以下。一次事务折一批：最旧的单元加上它后面直到 `fold.maxBatchTokens` 上限的所有可折单元，不管它们在 surface 上是否相邻（首尾之间的内容都是规划器已经判定可折的历史）；一批失败再逐个重试，只记录单独失败的单元。
    3. 压力 ≥ 软阈值且本次越线尚未发过提示 → 追加一条压缩提示（`user/message`，`source.kind = 'taskline'`，`form = 'notice'`），内容：压力百分比、可折单元清单（unitId、标题、约 tokens、seq 范围）、建议顺序、`compress` 调用方式；记录已发。
    4. 提示发出后等待 N 轮（默认 3）模型未处理 → 自动折叠（同 2），并重置提示状态。
    5. 折到软阈值以下或没有可折单元 → 返回最后一次结果或 `null`；没有可折单元且仍在硬阈值上 → 抛可读错误（与原生形状一致）。
  - `context-overflow`：先 `toolResultPruner.pruneSession`，再强制折叠最旧单元直到低于硬阈值，至少一个；没有可折单元返回 `null`。
- `compactNow(agent, signal, sourceCommandId)`（`/compact`）：在 `agent.runMaintenance` 里立即评估，从最旧单元折到软阈值以下，至少一个；没有可折单元返回 `null`（命令层按"无可折内容"呈现）。事务参数同原生：`owner: null, stability: 'selected-span', sourceCommandId, flush`。
- `compactRegion(start, end, agent, signal)`：外部按位置折叠一个区间，事务参数 `owner: 'current-turn', stability: 'whole-surface'`。
- `summarize()`：不再调 `super.summarize`（它的八段指令是模块常量，换不掉），自己发这一次请求——结构照搬 DSH 的 `summarizeWithLlm`（重放前缀 + 最后一条指令，`purpose: 'compaction'`，只留文本块，再 `frameSummary`），最后一条指令换成摘要规格 + 单元标签，并沿用会话当前请求的 `reasoningEffort`（MiniMax-M4 拒绝不带思考的请求）。引擎自动折叠、再折叠、模型摘要因此是同一种格式（[ADR 0006](adr/0006-engine-summaries-follow-the-taskline-spec.md)）。

**事务**：所有折叠都经 `compactSurfaceRegion(deps, session, start, end, agent, options, signal)`；`deps.summarize` 在引擎路径指向 `this.summarize`，在模型路径（`compress` 工具）是返回模型摘要的桩。事件形状保持 DSH 标准：`compaction/start → compaction/summary → user/message{op:'replace'} → compaction/end`。

**单元规划**（`planUnits(session)`，纯函数，输入 tree、surface、measurement、turn 边界、配置）：

1. 候选区域：已关闭的叶子任务；已关闭父任务范围减去子任务范围后的连续段；间隙（任务范围之外的消息）。
2. 保护窗口：有未关闭根任务且其 tokens ≤ `L1` → 保护 `[根任务.start, 末尾]`；否则保护当前轮；当前轮 tokens > `L2` → 只保护最近 `N` 条。surface 首节点（system 头）永远保护。`L1 / L2 / N` 为内部常量。
3. 候选与保护窗口求差：单元结束位置在保护窗口内 → 不可折。尾部间隙只取保护窗口之前的部分。
4. 回落：未关闭根任务 tokens > `L1` 时，其范围内**已结束的整轮**（轮内没有未关闭的子任务）成为单元，kind = `task-partial`，折叠后记为该任务的 `partial`。
5. 分段：单元 tokens > `maxChunk`（默认 30k）→ 在轮边界切成 ≤ `maxChunk` 的段；单轮仍超限 → 在工具配对边界按消息切。
6. 分层再折叠：没有原始单元可折且压力仍 ≥ 软阈值时，把 seq 连续相邻的折叠摘要按 4 条一组再折一层，kind = `summary-group`，允许任务与间隙混组；上层单元范围 = 子单元范围的并。
7. 工具结果豁免：保护窗口内 `read / bash` 等大体积工具结果所在的消息对可以被折（bili 的 `neverPreserveRecentTools` 思路），其它内容仍保护。

单元 id：`t-<taskId>`、`t-<taskId>#<n>`（分段/部分折叠）、`gap-<startSeq>`、`fold-<n>`（再折叠）。

**挂载**（engine 宿主侧入口，常开）：
- `ctx.on('internal/config', hook, { global: true })`：递归遍历 resolved config 的 `plugins`（含 group 行的 `config` 数组），把 `name === '@deepseek-ai/dsh-compaction-basic'` 的行改为 `name: 'dsh-taskline-engine'`。
- `ctx.reflect.provide('tasklineCompactionPolicy', { owner: 'dsh-taskline' })`：门闩服务，保证 hook 先于 preset 解析注册。
- preset 内的引擎实例通过 `dsh-taskline-core` 的纯函数读取任务事件与设置（模块级共享，不跨 realm 取服务）。

### F. 取回

- `recall({ unitId?, query? })`：
  - 从会话日志按单元的 seq 范围读原文（`snapshotEvents`），取 `user / assistant / tool` 文本；assistant 的工具调用以「工具名 + 参数 JSON」进语料（跑过的命令可搜）；每步注入的行（`source.kind` 不是 `user` 的 user 消息：taskline 状态、时间、运行时上下文、技能目录）和 taskline 读工具（`task_tree / task_tasks / task_read`）的结果（只是状态的 JSON 回显）不进语料；段落排序：命中的不同词数多的在前，其次命中数，模型自己的话与工具调用参数排在工具结果之前；
  - 带 `unitId` 与 `query`：按行/段落切分，完全相同的段落只出现一次，取命中片段（每段 ≤ 600 字，最多 8 段，按命中数排序，同命中数短段在前）；
  - 只带 `unitId`：整单元原文，超过 `recall.maxTokens`（默认 8k）拒绝并提示带 query；
  - 只带 `query`：跨所有已折叠单元搜索（含被回退作废的折叠），单元按命中的不同词数、再按命中数排序（同分从旧到新），每页 8 个，`offset` 翻页；返回命中的 `unitId`、标题、seq 范围与每单元 ≤ 2 段，不取回任何单元——先定位再取回；
  - 命中的原文作为 `recall` 工具的结果返回（`{ unitId, passages: [{ seq, role, text }], chars }`），由宿主追加为 tool/result——天然排在工具调用之后；不替换、不恢复；写一条 `recall` 事件。曾在调用中直接追加 `user/message`，那一行落在 assistant 的工具调用与工具结果之间，Anthropic 格式的端点（MiniMax 的 `/anthropic`）此后每个请求都报 2013「tool call result does not follow tool call」，所以改为工具结果。
- 取回内容是普通上下文，随所在区域一起折叠；UI 在「折叠」页显示为「取回」记录。

### G. 工具面（模型与子代理同一套）

| 工具 | 参数 | 说明 |
|---|---|---|
| `task_tree` | `{ title?, description? }` | 读取本会话的树；不存在时创建 |
| `task_tasks` | `{ patches: [{ id?, parentTaskId?, title, description?, status?, done?, note?, details? }] }` | 批量创建/修改；无 `id` 为创建；`status → done/retired` 即关闭；`reopen` 由 `status` 从关闭态改回未关闭表达 |
| `task_read` | `{}` | 树、可折单元、最近 20 条折叠记录（带标题与 seq 范围）、取回与提示记录、压力 |
| `compress` | `{ units: [{ unitId, summary }] }` | 模型写摘要折叠；折叠前的拒绝按单元计：不可折（未关闭、在保护窗口内、不存在）、不足 50 字、大单元过薄（≥5k tokens 不到 3%）的进 `rejected` 带原因（过薄的附目标篇幅），其余照常折；事务拒绝的单元进 `skipped` 带原因；成功的每个单元带 `ratio`；摘要按摘要规格 |
| `recall` | `{ unitId?, query? }` | 见 F；只带 `query` 是跨单元搜索 |

- 模型没收到提示也可以 `compress`，只要单元可折。
- 摘要要求（四处一致：`compress` 描述、压缩提示、系统提示词、引擎摘要指令，共用 `host/i18n.js` 的 `summarySpec`）：首行单元标题；四段——用户要求 / 关键事实 / 结论与决策 / 未完事项，每段密集要点。数字带单位、报错码、主机与服务名、配置项、路径、命令、签名原样保留，并写明是怎么确认的；决策带理由；已执行的操作与仅是建议的分开写；未完事项明确列出，没有写「无」。**详细度靠必写清单保证，不靠比例**：关键事实必写带行号的路径、命令与配置值、报错与修复、怎么验证的；结论与决策必写每个决定及理由、用户在这一段的纠正 / 偏好 / 约束；未完事项必写要求了没做完的、等用户拍板的问题、下一步。篇幅：不少于 5k tokens 的单元不少于其 5%、约 5%–15%，小单元 50 字是下限；压缩提示给每个单元直接标目标篇幅（如「写 1073–3218 tokens」）；`compress` 对大单元不到 3% 的摘要直接拒绝并附目标篇幅，单元保持可折，模型同轮重写。定位：假设读者几个月后只看这段摘要、没有原文。

### H. UI

- 右栏 tab（`sidebarRightTabs.register` + `sidebar.right.pane.tab`）两页：「任务」「折叠」。
  - 任务页：timeline 式树（分组折叠、状态、分段进度 `done/active/pending/blocked`、优先级不做）；行内折叠徽标「已折叠 x → y」/「部分折叠 N 段」，点开看摘要；操作：开始（规划任务）、关闭、重开、暂停/继续、编辑 note/details。
  - 折叠页：折叠记录（单元、范围、前后大小、摘要来源、可展开摘要）与取回记录，按时间倒序。
- 间隙不进任务树，只在折叠页显示为「未归属对话」。
- 输入区 dock（`conversation.input.dock`，order 30）：当前任务、进度、可折单元数。
- 聊天：折叠由 DSH 渲染为压缩节点（不带 `sourceCommandId`），`/compact` 为命令卡；压缩提示与状态注入显示为「上下文注入 · taskline」。
- 工具卡（`tool.call.toolview`）key：`task_tree / task_tasks / task_read / compress / recall`；默认折叠，显示任务标题，不显示 id。
- 样式只用 `--dsw-*` token，不出现 emoji。
- 设置：`plugins.bundle.config`（key = `dsh-taskline`），写回走 DSH settings 服务（`configForms.get('taskline').mutate`）。

### I. 配置

| 键 | 默认 | 校验 |
|---|---|---|
| `pressure.softRatio` | 0.6 | 0.1–0.95 |
| `pressure.hardRatio` | 0.85 | softRatio–1 |
| `pressure.nudgeWaitTurns` | 3 | 1–20 整数 |
| `pressure.autoFold` | true | — |
| `fold.maxChunkTokens` | 30000 | 2000–200000 整数 |
| `fold.refoldGroupSize` | 4 | 2–10 整数 |
| `recall.maxTokens` | 8000 | 500–50000 整数 |
| `nesting.maxDepth` | 0 | 0–5 整数 |
| `state.enabled` | true | —（每步注入任务状态） |

- 保护窗口回落常量 `L1 / L2 / N` 与工具豁免清单为内部常量，不暴露。
- schemastery 声明，字段 `.volatile()`；越界返回可读错误。

### J. 兼容与升级

- 目标 DSH 0.2.3-alpha.2；`engines.dsh` 锁 `>=0.2.2-0 <0.3.0`。
- `internal/config` hook 与 preset 的 `inject` 覆盖依赖 cordis/loader 内部行为：每次 DSH 升级先跑 headless 验收（挂载生效、`/compact` 走 taskline、原生自动路径未注册），再人工 web 冒烟。
- `appendPluginRecord` 为 experimental API，同上处理。

### K. 已知限制

- 任务边界按消息锚点。同一轮里先关闭 A 再新建/开始 B（无论分几次调用还是在同一次调用里），B 的起点是 A 的结束位置之后的第一个 surface 节点：批内后面的补丁看得到前面的关闭（`planPatches` 把批内最近一次关闭的终点作为后续根任务起点的下限），不会退回到本轮用户消息而吞进 A 的工作。
- 折叠摘要不可恢复为原文，只能取回（`recall` 返回原文）。
- 不做跨会话的任务视图；不做旧记录迁移。

## Testing Decisions

- 纯函数单测：事件 fold 与硬规则（单已开始根任务、规划与开始、绝不自动关闭、分叉继承）、`planUnits`（保护窗口三级回落、分段、回落到轮、分层分组）、`recall` 片段选择、`compress` 校验。
- 引擎单测：`compactIfNeeded` 三条路径的触发条件与顺序（stub `compactSurfaceRegion`）、`/compact` 行为、`summarize` 覆写的输入形状、`internal/config` hook 的改名与未命中行为。
- surface 单测：surface 模型复刻宿主 fold（append / replace / 遮蔽）；被回退的轮次的事件作废且释放根任务名额；taskline 检查点代表其内容、外来检查点不代表；一对一改写仍算在；再折叠沿链代表；检查点被撤掉时折叠进 `undoneFolds`；投影 wire 只含有效事件且视图不变时保持同一引用。
- headless 验收：隔离 `DSH_HOME` 启动，确认 preset 内 `compaction` 服务由 taskline 提供、原生自动路径未注册、`/compact` 走 taskline。
- 真实 web 验收（截图为准）：任务创建/关闭/重开；软阈值压缩提示出现在「上下文注入」；模型调用 `compress` 后的压缩节点与折叠记录；`/compact` 命令卡；`recall` 返回原文与「取回」记录；大任务分段与部分折叠徽标。
