# ADR 0020：块生命周期与宿主限制清单

- 状态：已采纳（2026-12-10）
- 关联：[ADR 0008](0008-released-summaries-exist-once.md)（摘要只存在一份）、[ADR 0005](0005-event-validity-follows-the-surface.md)（事件有效性以 surface 为准）
- 源码对照：`billion-context/kernel/src/block-ops.ts`（acp_retire / acp_restore / acp_rewrite，默认关）、`hide-consumed.ts`、`decompress.ts`

## 背景

bili 的块生命周期工具（`compress.blockOps`，默认关）让模型管理自己的摘要：`acp_retire` 把一块的摘要从上下文撤下（留指针），`acp_rewrite` 原地重写摘要，`acp_restore` 恢复。taskline 的检查点是普通 user 行，DSH 允许 user/tool 消息原位替换—— retire/rewrite 可以照搬；其余几项受宿主限制。

## 决定

1. **`taskline_retire {unitId}`**：把一个已折叠单元的检查点行替换为一行 recall 指针（`[taskline] retired <unitId>: … recall({unitId}) returns it.`）。折叠记录与原文都在，`recall` 照常取回；重复退休幂等（认得自己的标记）。检查点的 `source`（含 `kind` 与 `tier`）原样保留——规划、层级体量、折叠页读这行的方式不变。
2. **`taskline_rewrite {unitId, summary}`**：把检查点行替换为新摘要，保留原 `## unitId` 标题行（归属与 `splitSections` 不受影响）；摘要长度沿用 50–20000 字校验。新摘要落为检查点后从调用参数释放（release 投影扩展到识别 `taskline_rewrite` 调用）——与 compress 同守 ADR 0008 的「只存在一份」。
3. 两者由 `compress.blockOps`（默认关）把门；替换走 `user/message` + `surfaceOp replace` + `sourceEventSeqs`，原始行留在日志，页面行即时更新。

## 宿主限制清单（bili 有、taskline 做不了的）

DSH 的请求内容是会话日志的纯函数（`llm/stream` 监听只读不写），插件不能在发送时改写请求；能做的只有「落一条记录 + 注册投影」。逐项：

| bili 的机制 | 结论 |
|---|---|
| `reasoning.drop`（丢弃已关闭轮次的推理块） | **做不了**：要改的是 assistant 消息，DSH 只允许投影替换 user/tool 消息 |
| 全量消息编号 `mNNNNN` | **不做**：给宿主的每条消息加标记同样要改请求；我们按单元 id 与 seq 范围寻址 |
| `outputHeadroomMaxPct`（钳制发出的 max_tokens） | **做不了**：改不了请求头；硬线改按真实预留的墙算（ADR 0015）补偿 |
| `streamSummary`、`reasoningGuard`、`degenerateRetry`、`outputSteering` | 不适用：属于 DSH 的适配器与回合循环 |
| `decompress`（原文回上下文）、`acp_restore` | 不做：ADR 0003 recall 只追加；`taskline_retrieve` / `recall` 分页取回覆盖同一需求 |
| `rules`（acp_rule 持久提醒） | 不适用：DSH 有自己的规则与记忆机制 |
| `promptPack`、`visibilityMarkers` | 不适用：精简/防模仿的是 bili 自注入的工具描述与叙述性回执；我们的工具结果是 JSON |
| `modelContextLimit` | 已有：窗口由 DSH 的模型路由声明 |
| `reconcile`（客户端回退校准） | 已有：ADR 0005，事件有效性以 surface 为准 |
| `requireRecommendation`（越界拒绝） | 已有且常开：`compress` 校验点名单元必须在当前计划里且可折 |
| `externalSummary` | 已有：引擎摘要走 DSH 压缩配置的专用摘要模型时只发区间（ADR 0014） |
| 紧急截断（0.95 超大工具输出截断） | 已有：硬折叠阶梯的裁剪/截断级 |

## 代价

- retire/rewrite 只在 `blockOps` 开启后出现在工具面；默认会话看不到。
- 推理块留在日志里：路由若回传推理，它的 tokens 会占上下文，靠折叠把它带走（bili 在折叠前就丢）。已知差异，marathon 观察占比再议。
