/**
 * taskline-core configuration (schemastery) and defaults.
 *
 * The loader validates the profile entry config against this schema. Every leaf
 * is volatile so the DSH settings service can write it at runtime.
 */
import z from '@deepseek-ai/schemastery'

export const DEFAULTS = Object.freeze({
  pressure: { softRatio: 0.6, hardRatio: 0.85, nudgeWaitTurns: 3, autoFold: true },
  fold: { maxChunkTokens: 30000, refoldGroupSize: 4, maxBatchTokens: 100000 },
  recall: { maxTokens: 8000 },
  nesting: { maxDepth: 0 },
  state: { enabled: true },
})

export const Config = z.object({
  pressure: z
    .object({
      softRatio: z.number().volatile().min(0.1).max(0.95).default(DEFAULTS.pressure.softRatio),
      hardRatio: z.number().volatile().min(0.2).max(1).default(DEFAULTS.pressure.hardRatio),
      nudgeWaitTurns: z.number().volatile().step(1).min(1).max(20).default(DEFAULTS.pressure.nudgeWaitTurns),
      autoFold: z.boolean().volatile().default(DEFAULTS.pressure.autoFold),
    })
    .default(DEFAULTS.pressure),
  fold: z
    .object({
      maxChunkTokens: z.number().volatile().step(1).min(2000).max(200000).default(DEFAULTS.fold.maxChunkTokens),
      refoldGroupSize: z.number().volatile().step(1).min(2).max(10).default(DEFAULTS.fold.refoldGroupSize),
      // Contiguous units up to this size are folded in one transaction with one summary call.
      maxBatchTokens: z.number().volatile().step(1).min(2000).max(500000).default(DEFAULTS.fold.maxBatchTokens),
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
      enabled: z.boolean().volatile().default(DEFAULTS.state.enabled),
    })
    .default(DEFAULTS.state),
})

/** Merge user config over defaults. Throws a readable error when hardRatio <= softRatio. */
export function resolveConfig(config) {
  const value = config === undefined || config === null ? {} : config
  const resolved = {
    pressure: { ...DEFAULTS.pressure, ...(value.pressure ?? {}) },
    fold: { ...DEFAULTS.fold, ...(value.fold ?? {}) },
    recall: { ...DEFAULTS.recall, ...(value.recall ?? {}) },
    nesting: { ...DEFAULTS.nesting, ...(value.nesting ?? {}) },
    state: { ...DEFAULTS.state, ...(value.state ?? {}) },
  }
  if (resolved.pressure.hardRatio <= resolved.pressure.softRatio) {
    throw new Error(`taskline: pressure.hardRatio (${resolved.pressure.hardRatio}) must be greater than softRatio (${resolved.pressure.softRatio})`)
  }
  return resolved
}
