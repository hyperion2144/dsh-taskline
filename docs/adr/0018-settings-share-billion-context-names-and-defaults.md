# ADR 0018：设置与 billion-context 同名同默认

- 状态：已采纳（2026-12-10）
- 关联：[ADR 0015](0015-triggers-follow-billion-context-decide-nudge.md)、[ADR 0016](0016-tiered-summaries-follow-billion-context.md)、[ADR 0017](0017-protection-is-the-task-or-the-recent-zone.md)、[ADR 0019](0019-tool-results-are-stored-on-arrival.md)
- 源码对照：`billion-context/docs/configuration.zh-CN.md` 的 compress 参数参考（全局层级）、`kernel/src/config.ts`

## 背景

此前 taskline 的设置面是自创的（`pressure.*`、`fold.refoldGroupSize`、`fold.pruneToolResults`），键名、默认值和语义都对不上 billion-context，用户无法按 bili 文档对照调参，分层阈值甚至没有暴露。

## 决定

1. **`compress.*` 与 bili 同名同默认**，走 DSH 的 settings 服务（`.volatile()` 叶子）。核心键：`maxContextLimit 0.75`、`escalationThresholdPercent 0.70`、`emergencyThresholdPercent 0.95`、`nudgeGrowthTokens 50000`、`tierNudgeTokens {t1:0,t2:0,t3:0}`（0 = 派生：t1 = 增长门，t2/t3 = ×1.5）、`tiers true`、`tier2Trigger 1000` / `tier3Trigger 2000`（bili 现值等于关）、`minPressureBenefitTokens 0`（0 = max(5000, 1% × 窗口)；填 1 = 不设下限）、`requireUsageSampleForPressure true`、`maxEstimateHoldRounds 2`、`nudgeModelDecided false` / `nudgeDecisionMaxTokens 200`、`requireNudge false`、`postComPressTail false`、`preserveRecentMessages 3` / `preserveRecentTokens 5000`、`protectedUserPatterns []`、`protectedTools []` / `protectedLatestTools []`、`neverPreserveRecentTools ['recall','read','bash']`、`minCompressRangeChars 5000`、`minSummaryLength 50` / `maxSummaryLength 20000`、`hardRatio 0.85`（taskline 自己的硬折叠）、`blockOps false`、`ccr {enabled:true, minToolTokens:4000, maxHeadChars:96, retrieveInlineTokens:4000, excludeTools:[]}`、`absorb {enabled:false, minToolTokens:4000, contextThresholdPct:0, excludeTools:[]}`。
2. **`pressure` 组整体删除**，`fold.refoldGroupSize`、`fold.pruneToolResults`、`pressure.autoFold`、`pressure.nudgeWaitTurns` 删除（裁剪由 CCR 取代）。旧配置里残留的未知键被忽略：`resolveConfig` 按白名单合并，只保留 defaults 已知键，schemastery 不拒绝未知键。
3. **最小可折量按字符**（bili 的 `minCompressRange` 本义是 5000 字符）：`compress` 校验与推荐合计都用 `surfaceText(...).length`，不再换算 tokens。
4. 保留的 taskline 自有键：`fold.maxChunkTokens`、`fold.maxBatchTokens`、`fold.engineFillsGaps`、`recall.maxTokens`、`nesting.maxDepth`、`state.everyTurn`。设置页按「触发、分层、保护区、校验、工具结果、提示词」分组。

## 代价

- 设置约 35 项，比原来多一倍；分组与提示文案（`settings.stepHint` 等）同步改写，UI 已重建。
