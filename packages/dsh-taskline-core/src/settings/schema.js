/**
 * taskline-core configuration (schemastery) and defaults.
 *
 * The loader validates the profile entry config against this schema; the values
 * the runtime reads come from `resolveConfig`, which merges the raw entry config
 * over `DEFAULTS` and ignores keys it does not know — an old profile's
 * `pressure` block is dropped, not fatal.
 *
 * The `compress` group carries billion-context's compress.* keys under the same
 * names and the same defaults (ADR 0018), so its configuration documentation
 * doubles as ours. `compress.hardRatio` is taskline's own: the hard line past
 * which the engine folds by itself (ADR 0009).
 */
import z from '@deepseek-ai/schemastery'

export const DEFAULTS = Object.freeze({
  compress: {
    // The percentage bands judge against the model's context window; the hard
    // line judges against what a request can fill (units/pressure.js).
    maxContextLimit: 0.75,
    emergencyThresholdPercent: 0.95,
    nudgeGrowthTokens: 50000,
    tierNudgeTokens: { t1: 0, t2: 0, t3: 0 },
    tiers: true,
    tier2Trigger: 1000,
    tier3Trigger: 2000,
    minPressureBenefitTokens: 0,
    requireUsageSampleForPressure: true,
    maxEstimateHoldRounds: 2,
    nudgeModelDecided: false,
    nudgeDecisionMaxTokens: 200,
    requireNudge: false,
    postComPressTail: false,
    preserveRecentMessages: 3,
    preserveRecentTokens: 5000,
    protectedUserPatterns: [],
    protectedTools: [],
    protectedLatestTools: [],
    neverPreserveRecentTools: ['recall', 'read', 'bash'],
    minCompressRangeChars: 5000,
    maxSummaryLength: 20000,
    minSummaryLength: 50,
    // On, like bili's proxy mode: oversized tool results are stored at arrival
    // and the model recalls the original by unitId.
    ccr: { enabled: true, minToolTokens: 4000, maxHeadChars: 96, retrieveInlineTokens: 4000, excludeTools: [] },
    absorb: { enabled: false, minToolTokens: 4000, contextThresholdPct: 0, excludeTools: [] },
    reasoning: { drop: true, threshold: 2048, tail: false },
    injectTool: true,
    injectNudge: true,
    injectPhilosophy: true,
    acknowledgePromptsRisk: false,
    prompts: {},
    messageTimestamps: true,
    blockOps: false,
    search: { planAware: false },
    priceProfile: { w: 1, r: 0.1, q: 4 },
    hardRatio: 0.85,
  },
  fold: { maxBatchTokens: 100000, engineFillsGaps: false },
  recall: { maxTokens: 8000 },
  // One level of subtasks by default: the prompt asks for subtasks under the open
  // root, and a limit of 0 refused them (review #76).
  nesting: { maxDepth: 2 },
  // The task-state row goes in when the session opens and again when the state
  // the model can still see has moved, the way the harness injects its runtime
  // context (review #77). `everyTurn` puts it in at every turn's opening as well.
  state: { everyTurn: false },
  // 0.3.0 task discipline over the Timeline plugin (ADR timeline): the guard
  // rejects the calls that would break attribution; autoEnableTimeline is the
  // one-shot enable on first start (t-31.4).
  tasks: { guard: true, autoEnableTimeline: true },
})

export const Config = z.object({
  compress: z
    .object({
      maxContextLimit: z.number().volatile().min(0).max(1).default(DEFAULTS.compress.maxContextLimit),
      emergencyThresholdPercent: z.number().volatile().min(0).max(1).default(DEFAULTS.compress.emergencyThresholdPercent),
      nudgeGrowthTokens: z.number().volatile().step(1).min(0).max(1000000).default(DEFAULTS.compress.nudgeGrowthTokens),
      tierNudgeTokens: z
        .object({
          t1: z.number().volatile().step(1).min(0).max(1000000).default(0),
          t2: z.number().volatile().step(1).min(0).max(1000000).default(0),
          t3: z.number().volatile().step(1).min(0).max(1000000).default(0),
        })
        .default(DEFAULTS.compress.tierNudgeTokens),
      tiers: z.boolean().volatile().default(DEFAULTS.compress.tiers),
      tier2Trigger: z.number().volatile().step(1).min(1).max(1000000).default(DEFAULTS.compress.tier2Trigger),
      tier3Trigger: z.number().volatile().step(1).min(1).max(1000000).default(DEFAULTS.compress.tier3Trigger),
      minPressureBenefitTokens: z.number().volatile().step(1).min(0).max(1000000).default(DEFAULTS.compress.minPressureBenefitTokens),
      requireUsageSampleForPressure: z.boolean().volatile().default(DEFAULTS.compress.requireUsageSampleForPressure),
      maxEstimateHoldRounds: z.number().volatile().step(1).min(0).max(10).default(DEFAULTS.compress.maxEstimateHoldRounds),
      nudgeModelDecided: z.boolean().volatile().default(DEFAULTS.compress.nudgeModelDecided),
      nudgeDecisionMaxTokens: z.number().volatile().step(1).min(1).max(10000).default(DEFAULTS.compress.nudgeDecisionMaxTokens),
      requireNudge: z.boolean().volatile().default(DEFAULTS.compress.requireNudge),
      postComPressTail: z.boolean().volatile().default(DEFAULTS.compress.postComPressTail),
      preserveRecentMessages: z.number().volatile().step(1).min(0).max(1000).default(DEFAULTS.compress.preserveRecentMessages),
      preserveRecentTokens: z.number().volatile().step(1).min(0).max(1000000).default(DEFAULTS.compress.preserveRecentTokens),
      protectedUserPatterns: z.array(z.string()).volatile().default(DEFAULTS.compress.protectedUserPatterns),
      protectedTools: z.array(z.string()).volatile().default(DEFAULTS.compress.protectedTools),
      protectedLatestTools: z.array(z.string()).volatile().default(DEFAULTS.compress.protectedLatestTools),
      neverPreserveRecentTools: z.array(z.string()).volatile().default(DEFAULTS.compress.neverPreserveRecentTools),
      minCompressRangeChars: z.number().volatile().step(1).min(0).max(1000000).default(DEFAULTS.compress.minCompressRangeChars),
      maxSummaryLength: z.number().volatile().step(1).min(0).max(1000000).default(DEFAULTS.compress.maxSummaryLength),
      minSummaryLength: z.number().volatile().step(1).min(0).max(100000).default(DEFAULTS.compress.minSummaryLength),
      ccr: z
        .object({
          enabled: z.boolean().volatile().default(DEFAULTS.compress.ccr.enabled),
          minToolTokens: z.number().volatile().step(1).min(0).max(1000000).default(DEFAULTS.compress.ccr.minToolTokens),
          maxHeadChars: z.number().volatile().step(1).min(0).max(100000).default(DEFAULTS.compress.ccr.maxHeadChars),
          retrieveInlineTokens: z.number().volatile().step(1).min(0).max(1000000).default(DEFAULTS.compress.ccr.retrieveInlineTokens),
          excludeTools: z.array(z.string()).volatile().default(DEFAULTS.compress.ccr.excludeTools),
        })
        .default(DEFAULTS.compress.ccr),
      absorb: z
        .object({
          enabled: z.boolean().volatile().default(DEFAULTS.compress.absorb.enabled),
          minToolTokens: z.number().volatile().step(1).min(0).max(1000000).default(DEFAULTS.compress.absorb.minToolTokens),
          contextThresholdPct: z.number().volatile().min(0).max(1).default(DEFAULTS.compress.absorb.contextThresholdPct),
          excludeTools: z.array(z.string()).volatile().default(DEFAULTS.compress.absorb.excludeTools),
        })
        .default(DEFAULTS.compress.absorb),
      reasoning: z
        .object({
          drop: z.boolean().volatile().default(DEFAULTS.compress.reasoning.drop),
          threshold: z.number().volatile().step(1).min(0).max(1000000).default(DEFAULTS.compress.reasoning.threshold),
          tail: z.boolean().volatile().default(DEFAULTS.compress.reasoning.tail),
        })
        .default(DEFAULTS.compress.reasoning),
      injectTool: z.boolean().volatile().default(DEFAULTS.compress.injectTool),
      injectNudge: z.boolean().volatile().default(DEFAULTS.compress.injectNudge),
      injectPhilosophy: z.boolean().volatile().default(DEFAULTS.compress.injectPhilosophy),
      acknowledgePromptsRisk: z.boolean().volatile().default(DEFAULTS.compress.acknowledgePromptsRisk),
      prompts: z.any().volatile().default(DEFAULTS.compress.prompts),
      messageTimestamps: z.boolean().volatile().default(DEFAULTS.compress.messageTimestamps),
      blockOps: z.boolean().volatile().default(DEFAULTS.compress.blockOps),
      search: z
        .object({ planAware: z.boolean().volatile().default(DEFAULTS.compress.search.planAware) })
        .default(DEFAULTS.compress.search),
      priceProfile: z
        .object({
          w: z.number().volatile().min(0).default(DEFAULTS.compress.priceProfile.w),
          r: z.number().volatile().min(0).default(DEFAULTS.compress.priceProfile.r),
          q: z.number().volatile().min(0).default(DEFAULTS.compress.priceProfile.q),
        })
        .default(DEFAULTS.compress.priceProfile),
      hardRatio: z.number().volatile().min(0.2).max(1).default(DEFAULTS.compress.hardRatio),
    })
    .default(DEFAULTS.compress),
  fold: z
    .object({
      // Contiguous units up to this size are folded in one transaction with one summary call.
      maxBatchTokens: z.number().volatile().step(1).min(2000).max(500000).default(DEFAULTS.fold.maxBatchTokens),
      // Off by default: when the model's compress names two units with another unit
      // between them, that unit folds with them and the engine writes its summary,
      // instead of splitting the fold into two replacements.
      engineFillsGaps: z.boolean().volatile().default(DEFAULTS.fold.engineFillsGaps),
    })
    .default(DEFAULTS.fold),
  recall: z
    .object({
      maxTokens: z.number().volatile().step(1).min(500).max(50000).default(DEFAULTS.recall.maxTokens),
    })
    .default(DEFAULTS.recall),
  nesting: z
    .object({
      maxDepth: z.number().volatile().step(1).min(0).max(5).default(DEFAULTS.nesting.maxDepth),
    })
    .default(DEFAULTS.nesting),
  state: z
    .object({
      everyTurn: z.boolean().volatile().default(DEFAULTS.state.everyTurn),
    })
    .default(DEFAULTS.state),
  tasks: z
    .object({
      // Reject the timeline_tasks calls that would break attribution (R1/R2/R3);
      // off, violations are only named in the state row.
      guard: z.boolean().volatile().default(DEFAULTS.tasks.guard),
      // Try enabling the Timeline bundle once on first start, then never again.
      autoEnableTimeline: z.boolean().volatile().default(DEFAULTS.tasks.autoEnableTimeline),
    })
    .default(DEFAULTS.tasks),
})

/** Merge the raw config over the defaults; unknown sections and keys are dropped. */
export function resolveConfig(config) {
  const value = config === undefined || config === null ? {} : config
  return {
    compress: mergeSection(DEFAULTS.compress, value.compress),
    fold: mergeSection(DEFAULTS.fold, value.fold),
    recall: mergeSection(DEFAULTS.recall, value.recall),
    nesting: mergeSection(DEFAULTS.nesting, value.nesting),
    state: mergeSection(DEFAULTS.state, value.state),
    tasks: mergeSection(DEFAULTS.tasks, value.tasks),
  }
}

/** One level of nesting is merged field-wise, like bili's compress merges. */
function mergeSection(defaults, value) {
  const merged = { ...defaults }
  if (value === null || typeof value !== 'object') return merged
  for (const key of Object.keys(defaults)) {
    const incoming = value[key]
    const inner = defaults[key]
    if (inner !== null && typeof inner === 'object' && !Array.isArray(inner)) {
      merged[key] = { ...inner, ...(incoming ?? {}) }
    } else if (incoming !== undefined) {
      merged[key] = incoming
    }
  }
  return merged
}
