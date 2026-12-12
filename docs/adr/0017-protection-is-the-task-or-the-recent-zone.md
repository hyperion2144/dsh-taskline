# ADR 0017：保护是任务，或者回退 billion-context 的近期区

- 状态：已采纳（2026-12-10）
- 关联：[ADR 0015](0015-triggers-follow-billion-context-decide-nudge.md)（触发）、[ADR 0009](0009-past-the-hard-line-everything-folds.md)（硬折叠不受保护区约束）
- 源码对照：`billion-context/kernel/src/protected.ts`（`ALWAYS_PROTECTED_TOOLS`、`protectedLatestTools`、用户文本模式）、`config.ts` 的 `preserveRecentMessages 3` / `preserveRecentTokens 5000` / `neverPreserveRecentTools`（内核默认 `["decompress","search_context","read","bash"]`）

## 背景

taskline 原保护区三级回落：整个开放根任务（≤ 48k）→ 当前轮（≤ 24k）→ 最近 8 条。前两级是自创数字，第三级比 bili 的近期区（3 条消息 / 5000 tokens）宽得多。用户裁定：保护区按 bili 的结合任务保护——只有大任务（超限额的开放根任务）才退到 bili 的方式，防止一直做一个大任务导致无法压缩。

## 决定

两级（`units/protect.js` 的 `protectedWindow`）：

1. **任务保护**：未关闭根任务的 tokens ≤ max(24000, 5% × 窗口) 时，`[根任务.start, 末尾]` 整段保护（level `task`）。超大任务不享受整段保护。
2. **回退到近期区**（level `recent`）：最近 `preserveRecentMessages`（3）条**对话消息**，并且最近 `preserveRecentTokens`（5000）以内的消息也保护——取更宽（bili 的 OR 语义）。工具结果若属于 `neverPreserveRecentTools`（默认 `recall, read, bash`），不计为消息、不计入体量，且在区内可折（引擎排气的豁免，对应 bili 的 `neverPreserveRecentTools`）。

**绝对屏障**（ wherever it sits，永不折，替代原「当前轮/最近一条」的软保护）：

- 会话的**第一条真实用户消息**（任务意图，bili 的 first-user-message 保护）；
- `protectedTools` 清单里工具的结果（全历史硬排除）；
- `protectedLatestTools` 清单里工具的**最新一次**结果（todo 类覆盖式工具）；
- 用户文本命中 `protectedUserPatterns` 字面子串的消息。

屏障由规划器硬执行（`planUnits` 的 `isBarrier`）：单元与蒸馏组都在屏障处切开、断组——提示词可以请求折任何东西，内核强制下限（bili 的 filter 阶段哲学）。system 头照旧永不折。

**超大任务回退后**，它已结束的整轮成为 `task-partial` 单元，任务保持未关闭（原逻辑不变）。删除「当前轮 24k」「最近 8 条」两档与 `turnLayout` 在保护区里的角色。

## 代价

- 近期区从「整轮」缩到「3 条 / 5000 tokens」后，当前轮较早的内容（比如本轮第一次读的文件）可折。工具配对平衡与局部单元机制已有，单测覆盖。
- 第一条用户消息永远可见：长会话里它是几 k tokens 的固定开销——bili 也付这个钱（任务意图对长上下文注意力可测地有帮助，论文 §3.7）。
