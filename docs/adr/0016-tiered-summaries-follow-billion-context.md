# ADR 0016：三层摘要照搬 billion-context

- 状态：已采纳（2026-12-10）
- 关联：[ADR 0015](0015-triggers-follow-billion-context-decide-nudge.md)（触发与各层门槛）、[ADR 0008](0008-released-summaries-exist-once.md)（摘要只存在一份）
- 源码对照：`billion-context/kernel/src/compression-rules.ts`（`TIER2_DISTILL_RULES`、`TIER3_CONDENSE_RULES`）、`unit-projection.ts`（单元投影）、论文 §3.2「块：多代分层」

## 背景

billion-context 的摘要块分三代：tier-1 总结原始消息区间，tier-2 把多个 tier-1 块蒸馏成一块（每个来源块 50–150 tokens），tier-3 把 tier-2 浓缩成更小的索引（每个来源块 30–60 tokens）。生产语料里 tier-1 占常驻 92%、tier-2 占 7%、tier-3 不足 1%——蒸馏是安全阀而非常规路径，但它是单会话容量亚线性增长（罗汉塔效应）的直接原因。taskline 此前只有一种「再折叠组」（按 4 条切块、有 2000 tokens 下限），没有层级，也没有蒸馏/浓缩两套规则文本。

## 决定

1. **块 = 表面上的一个折叠检查点，记录带 `tier`。** 折叠时算出：批内全是蒸馏组 → min(3, max(源 tiers) + 1)；混有原始单元 → 1。层级写进检查点的 `source.tier`（DSH 重放安全，`platform.checkpointSource` 传递），折叠事件带 `tier`，记录与 wire 投影随行。
2. **可蒸馏的单元 = 一段相邻的检查点**（kind `summary-group`，id `fold-<seq>`，组带 `tiers` 与每层 `counts`）。相邻规则不变：中间只隔够不上单元的零头或 taskline 自己的行，绝对屏障（受保护内容、首条用户消息）断组。删除「按 4 条切块」与组自己的体积下限——是否蒸馏只看各层门槛（ADR 0015 的增长门第 2、3 条与数量触发）。
3. **体量**：一级可折量 = 字符数够 `minCompressRangeChars` 的原始单元合计；一级摘要合计 = 可折叠段里一级检查点的合计；二级摘要合计同理。蒸馏触发要求「上一层的摘要体量够门槛 **且** 大于一级可折量」（bili 的 token-mass 比较：10:1 压缩后的摘要对原始体量比较会饿死，所以比的是摘要层自身）。
4. **规则文本**：`summarySpec.distill` 与 `summarySpec.condense` 照搬 bili 的 `TIER2_DISTILL_RULES` / `TIER3_CONDENSE_RULES`，中英各一份。保留项（决定与理由、结果与版本、教训、约束、开放目标逐字传递）、丢弃项（行号、过程、评审细节）、格式（`Source:` 头、每来源块要点数）与篇幅目标（50–150 / 30–60 tokens/块）原样保留；示例里的块 id 换成我们的 `fold-<seq>`。
5. **蒸馏记录不挂任务**，标题「二级摘要（N 条）」，`units` 里保留每个来源检查点的记录 id。**投影**推导 `distilledInto`：一条 tier-2+ 记录覆盖区间内的任务标为「已并入上层摘要 {unit}」，折叠行显示 `T2`/`T3` 徽标。**recall 不变**（ADR 0003）：按单元 id 仍取得到一级摘要与原文。
6. **晋升**（存活 5 轮标年老）只用于显示，不参与触发——与 bili 内核一致（`advanceSurvival` 只喂报告）。

## 代价

- marathon 规模下 tier-2/3 大概率不会自然触发（bili 生产里 tier-2 只占 3.5%），靠单测与缩小门槛的功能检查覆盖。
- 蒸馏改写中段历史，重付区间比一级折叠大；bili 用数量触发默认关来控制频率，我们照搬默认。
