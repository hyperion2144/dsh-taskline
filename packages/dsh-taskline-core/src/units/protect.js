/**
 * Lines the engine judges, and the protected window: the newest content that is
 * never folded.
 *
 * The trigger constants are billion-context's compress defaults (ADR 0015): the
 * growth gate is a flat token step that does not scale with the window, the
 * percentage bands judge against the model's context window, and the hard line —
 * taskline's own backstop the plan keeps (ADR 0009) — judges against what a
 * request can fill, so the bands always fire before the engine does.
 *
 * Protection is two levels (ADR 0017): the whole open root task while it is
 * small enough, then billion-context's recent zone.
 */

import { DEFAULTS } from '../settings/schema.js'

// billion-context's growth gate and its anti-thrash floor (kernel config.ts:
// growthFloor/growthCap 50000, minGrowthFloor 20000, minGrowthRatio 0.45).
export const GROWTH_TOKENS = 50000
export const GROWTH_FLOOR_TOKENS = 20000
export const GROWTH_FLOOR_RATIO = 0.45
/** A distillation tier fires when its mass crosses the growth step times this (tier2GrowthMultiplier). */
export const TIER_MULTIPLIER = 1.5
/** The escalation band sits this far below the pressure band (kernel #8153). */
export const ESCALATION_MARGIN = 0.05
/** The pressure band needs at least this much reclaimable mass (minPressureBenefitTokens). */
export const MIN_BENEFIT_FLOOR = 5000
export const MIN_BENEFIT_SHARE = 0.01
/** The hard line never passes this share of what a request can fill (the request must still fit). */
export const HARD_WALL_SHARE = 0.95
/** A fold record shows as `old` after this many steps alive (kernel promotionThreshold; display only). */
export const PROMOTION_TURNS = 5

/** Share of the context window the forced fold past the hard line keeps verbatim (the stock engine's `retainRatio`). */
export const RETAIN_SHARE = 0.16

export const PROTECT_LIMITS = Object.freeze({
  /** Floor for the open-task limit; the limit itself scales with the context window. */
  openTaskTokens: 24000,
  /** Share of the context window above which an open task counts as oversized. */
  openTaskWindowShare: 0.05,
  /** Last-resort forced level: positions kept verbatim when even the retain window is unknown. */
  recentCount: 8,
})

const atLeast = (value, floor) => Math.max(floor, Math.round(value))
const resolve = (settings) => ({ ...DEFAULTS.compress, ...(settings?.compress ?? {}) })

/** The growth step: a flat token count; 0 keeps billion-context's default. */
function stepTokensOf(compress) {
  const value = Number(compress.nudgeGrowthTokens)
  return value > 0 ? atLeast(value, 1) : GROWTH_TOKENS
}

/** Per-tier mass thresholds; 0 keeps the derived default (t1 = step, t2/t3 = step × 1.5). */
function tierTokensOf(compress, step) {
  const pick = (value, fallback) => (Number(value) > 0 ? atLeast(Number(value), 1) : fallback)
  const distilled = Math.round(step * TIER_MULTIPLIER)
  return {
    1: pick(compress.tierNudgeTokens?.t1, step),
    2: pick(compress.tierNudgeTokens?.t2, distilled),
    3: pick(compress.tierNudgeTokens?.t3, distilled),
  }
}

/** The pressure band's minimum reclaimable mass: 0 = max(5000, 1% × window); 1 disables the floor. */
function minBenefitOf(compress, contextWindow) {
  const explicit = Number(compress.minPressureBenefitTokens) || 0
  if (explicit === 1) return 0
  if (explicit > 1) return atLeast(explicit, 0)
  return Math.round(Math.max(MIN_BENEFIT_FLOOR, contextWindow * MIN_BENEFIT_SHARE))
}

/** The hard line: hardRatio of the window, never past 95% of what a request can fill. */
function hardTokensOf(compress, contextWindow, usableWindow) {
  const byShare = Math.round(contextWindow * compress.hardRatio)
  const wall = Number.isFinite(usableWindow) && usableWindow > 0 ? Math.round(usableWindow * HARD_WALL_SHARE) : null
  return wall === null ? byShare : Math.min(byShare, wall)
}

/**
 * Where the engine acts, in tokens.
 *
 * The percentage bands (`bandTokens` pressure, `escalationTokens`, `emergencyTokens`)
 * are shares of the model's window; `hardTokens` is capped by what a request can
 * fill, so the model is always asked before the engine folds (ADR 0015).
 * `stepTokens` is the growth gate: a flat token count since the lowest level after
 * the last nudge, at least `growthFloorTokens` of real growth. `tierTokens` are the
 * per-tier mass thresholds. A nudge needs `minBenefit` of foldable mass; a compress
 * call folds `minCompressChars` characters at least.
 *
 * @param options.contextWindow the model's context window (bands judge this)
 * @param options.usableWindow the window less the output a request reserves (the hard line's cap)
 * @param options.settings resolved taskline settings
 * @returns every line in tokens, all null when the window is unknown
 */
export function pressureLines({ contextWindow, usableWindow = null, settings, fold }) {
  const unknown = {
    contextWindow: null, usableWindow: null, bandTokens: null, emergencyTokens: null, escalationTokens: null,
    hardTokens: null, stepTokens: null, growthFloorTokens: null, tierTokens: null, minBenefit: null,
    minCompressChars: null, minSummaryChars: null, maxSummaryChars: null, maxUnitChars: null,
  }
  if (!(Number.isFinite(contextWindow) && contextWindow > 0)) return unknown
  const compress = resolve(settings)
  const step = stepTokensOf(compress)
  return {
    contextWindow: Math.round(contextWindow),
    usableWindow: Number.isFinite(usableWindow) && usableWindow > 0 ? Math.round(usableWindow) : null,
    bandTokens: Math.round(contextWindow * compress.maxContextLimit),
    emergencyTokens: Math.round(contextWindow * compress.emergencyThresholdPercent),
    escalationTokens: Math.round(contextWindow * Math.max(0, compress.maxContextLimit - ESCALATION_MARGIN)),
    hardTokens: hardTokensOf(compress, contextWindow, usableWindow),
    stepTokens: step,
    growthFloorTokens: Math.max(GROWTH_FLOOR_TOKENS, Math.round(GROWTH_FLOOR_RATIO * step)),
    tierTokens: tierTokensOf(compress, step),
    minBenefit: minBenefitOf(compress, contextWindow),
    minCompressChars: atLeast(compress.minCompressRangeChars, 0),
    minSummaryChars: atLeast(compress.minSummaryLength, 0),
    maxSummaryChars: atLeast(compress.maxSummaryLength, 0),
    // The unit ceiling (ADR 0021): a task over it is not foldable until the model splits it.
    maxUnitChars: atLeast(fold?.maxUnitChars ?? 40000, 0),
  }
}

/**
 * Two levels, each the fallback for the one being too large (ADR 0017):
 *   1. the whole open root task, while it holds at most
 *      max(openTaskTokens, openTaskWindowShare × window) tokens;
 *   2. billion-context's recent zone — the caller walks it out of the message
 *      count and the token window (`recentFrom`).
 * The caller passes already-measured token sums so this stays a pure function.
 *
 * @param options.length number of surface positions
 * @param options.openRootStart position where the open root task starts, or null
 * @param options.openRootTokens tokens in the open root task span
 * @param options.recentFrom first position of the recent zone, or null
 * @param options.contextWindow model context window (scales the open-task limit)
 * @param options.limits overrides for the constants
 * @returns { protectedFrom, level: 'task' | 'recent' }
 */
export function protectedWindow(options) {
  const { length, openRootStart, openRootTokens, recentFrom, contextWindow } = options
  const limits = { ...PROTECT_LIMITS, ...(options.limits ?? {}) }
  const openTaskLimit = Number.isFinite(contextWindow) && contextWindow > 0
    ? Math.max(limits.openTaskTokens, Math.round(contextWindow * limits.openTaskWindowShare))
    : limits.openTaskTokens * 2
  if (openRootStart !== null && openRootTokens <= openTaskLimit) {
    return { protectedFrom: openRootStart, level: 'task' }
  }
  const from = Number.isFinite(recentFrom) ? Math.max(0, recentFrom) : length
  return { protectedFrom: Math.min(length, from), level: 'recent' }
}
