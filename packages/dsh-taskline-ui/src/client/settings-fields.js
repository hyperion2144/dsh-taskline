// The settings page's single field table. Every row names its settings path,
// control kind, bounds and locale keys once; the panel's draft state, the
// save diff and the rendered sections all derive from this list, so a new
// setting is one row — not a useState, a desired[] entry and a JSX block
// that have to stay in step by hand. The host schema (core settings/schema.js)
// stays the validation authority; the bounds here are only the input's.
//
// Restored from 0.2.0 for the 0.3.0 Plugins page (the 0.3.0 client rewrite
// dropped the settings slot). The task model moved to Timeline, so nesting
// depth is gone and the tasks group carries the two 0.3.0 switches instead.
export const SECTIONS = [
  {
    id: 'triggers',
    fields: [
      { key: 'band', path: ['compress', 'maxContextLimit'], kind: 'number', min: 0.2, max: 1, step: 0.05, fallback: 0.75 },
      { key: 'escalationDerived', kind: 'note' },
      { key: 'emergency', path: ['compress', 'emergencyThresholdPercent'], kind: 'number', min: 0.2, max: 1, step: 0.05, fallback: 0.95 },
      { key: 'growth', path: ['compress', 'nudgeGrowthTokens'], kind: 'number', min: 0, max: 1000000, step: 5000, fallback: 50000, hint: 'growthHint' },
      { key: 'minBenefit', path: ['compress', 'minPressureBenefitTokens'], kind: 'number', min: 0, max: 100000, step: 1000, fallback: 0, hint: 'minBenefitHint' },
      { key: 'guard', path: ['compress', 'requireUsageSampleForPressure'], kind: 'switch', fallback: true },
      { key: 'guardRounds', path: ['compress', 'maxEstimateHoldRounds'], kind: 'number', min: 0, max: 10, step: 1, fallback: 2 },
    ],
  },
  {
    id: 'tiers',
    fields: [
      { key: 'tiersOn', path: ['compress', 'tiers'], kind: 'switch', fallback: true },
      { key: 't1', path: ['compress', 'tierNudgeTokens', 't1'], kind: 'number', min: 0, max: 1000000, step: 5000, fallback: 0, hint: 'tierHint' },
      { key: 't2', path: ['compress', 'tierNudgeTokens', 't2'], kind: 'number', min: 0, max: 1000000, step: 5000, fallback: 0, hint: 'tierHint' },
      { key: 't3', path: ['compress', 'tierNudgeTokens', 't3'], kind: 'number', min: 0, max: 1000000, step: 5000, fallback: 0, hint: 'tierHint' },
      { key: 'tier2Trigger', path: ['compress', 'tier2Trigger'], kind: 'number', min: 1, max: 10000, step: 1, fallback: 1000 },
      { key: 'tier3Trigger', path: ['compress', 'tier3Trigger'], kind: 'number', min: 1, max: 10000, step: 1, fallback: 2000 },
    ],
  },
  {
    id: 'protection',
    fields: [
      { key: 'preserveMsg', path: ['compress', 'preserveRecentMessages'], kind: 'number', min: 0, max: 50, step: 1, fallback: 3 },
      { key: 'preserveTokens', path: ['compress', 'preserveRecentTokens'], kind: 'number', min: 0, max: 100000, step: 500, fallback: 5000 },
      { key: 'protectedTools', path: ['compress', 'protectedTools'], kind: 'list', fallback: [], hint: 'listHint' },
      { key: 'latestTools', path: ['compress', 'protectedLatestTools'], kind: 'list', fallback: [], hint: 'listHint' },
      { key: 'patterns', path: ['compress', 'protectedUserPatterns'], kind: 'list', fallback: [], hint: 'listHint' },
      { key: 'neverPreserve', path: ['compress', 'neverPreserveRecentTools'], kind: 'list', fallback: ['recall', 'read', 'bash'], hint: 'listHint' },
    ],
  },
  {
    id: 'validation',
    fields: [
      { key: 'minChars', path: ['compress', 'minCompressRangeChars'], kind: 'number', min: 0, max: 200000, step: 500, fallback: 5000 },
      { key: 'minSummary', path: ['compress', 'minSummaryLength'], kind: 'number', min: 0, max: 5000, step: 10, fallback: 50 },
      { key: 'maxSummary', path: ['compress', 'maxSummaryLength'], kind: 'number', min: 100, max: 100000, step: 1000, fallback: 20000 },
      { key: 'hard', path: ['compress', 'hardRatio'], kind: 'number', min: 0.2, max: 1, step: 0.05, fallback: 0.85 },
    ],
  },
  {
    id: 'toolResults',
    fields: [
      { key: 'ccrOn', path: ['compress', 'ccr', 'enabled'], kind: 'switch', fallback: true },
      { key: 'ccrMin', path: ['compress', 'ccr', 'minToolTokens'], kind: 'number', min: 0, max: 100000, step: 500, fallback: 4000 },
      { key: 'ccrHead', path: ['compress', 'ccr', 'maxHeadChars'], kind: 'number', min: 0, max: 2000, step: 16, fallback: 96 },
      { key: 'ccrInline', path: ['compress', 'ccr', 'retrieveInlineTokens'], kind: 'number', min: 500, max: 100000, step: 500, fallback: 4000 },
      { key: 'absorbOn', path: ['compress', 'absorb', 'enabled'], kind: 'switch', fallback: false },
      { key: 'absorbMin', path: ['compress', 'absorb', 'minToolTokens'], kind: 'number', min: 0, max: 100000, step: 500, fallback: 4000 },
      { key: 'absorbPct', path: ['compress', 'absorb', 'contextThresholdPct'], kind: 'number', min: 0, max: 1, step: 0.05, fallback: 0 },
    ],
  },
  {
    id: 'modelFace',
    fields: [
      { key: 'modelDecided', path: ['compress', 'nudgeModelDecided'], kind: 'switch', fallback: false },
      { key: 'decisionTokens', path: ['compress', 'nudgeDecisionMaxTokens'], kind: 'number', min: 50, max: 2000, step: 50, fallback: 200 },
      { key: 'requireNudge', path: ['compress', 'requireNudge'], kind: 'switch', fallback: false },
      { key: 'tail', path: ['compress', 'postComPressTail'], kind: 'switch', fallback: false },
      { key: 'blockOps', path: ['compress', 'blockOps'], kind: 'switch', fallback: false },
    ],
  },
  {
    id: 'fold',
    fields: [
      { key: 'maxBatch', path: ['fold', 'maxBatchTokens'], kind: 'number', min: 2000, max: 500000, step: 5000, fallback: 100000 },
      { key: 'fillsGaps', path: ['fold', 'engineFillsGaps'], kind: 'switch', fallback: false },
    ],
  },
  {
    id: 'recall',
    fields: [
      { key: 'recallMax', path: ['recall', 'maxTokens'], kind: 'number', min: 500, max: 50000, step: 500, fallback: 8000 },
    ],
  },
  {
    id: 'tasks',
    fields: [
      { key: 'tasksGuard', path: ['tasks', 'guard'], kind: 'switch', fallback: true },
      { key: 'autoEnableTimeline', path: ['tasks', 'autoEnableTimeline'], kind: 'switch', fallback: true },
      { key: 'everyTurn', path: ['state', 'everyTurn'], kind: 'switch', fallback: false },
    ],
  },
]

export const FIELDS = SECTIONS.flatMap((section) => section.fields)

export const readAt = (value, path) => path.reduce((node, key) => (node === null || node === undefined ? undefined : node[key]), value)

export const listValue = (entries) => (entries ?? []).map(String).join(', ')
export const listEntries = (text) => text.split(',').map((entry) => entry.trim()).filter((entry) => entry.length > 0)

const normalize = (field, raw) => {
  if (field.kind === 'number') return Number(raw)
  if (field.kind === 'switch') return Boolean(raw)
  return listEntries(raw)
}

const display = (field, stored) => {
  const value = readAt(stored, field.path ?? []) ?? field.fallback
  return field.kind === 'list' ? listValue(value) : value
}

/** The panel's editable draft: one entry per field, in display form. */
export function draftOf(stored) {
  return Object.fromEntries(FIELDS.filter((field) => field.kind !== 'note').map((field) => [field.key, display(field, stored)]))
}

const same = (a, b) => (Array.isArray(a) || Array.isArray(b) ? JSON.stringify(a ?? []) === JSON.stringify(b ?? []) : a === b)

/** Set ops for exactly the fields whose normalized draft differs from the stored value (review #80). */
export function opsOf(draft, stored) {
  return FIELDS
    .filter((field) => field.path !== undefined)
    .filter((field) => !same(readAt(stored, field.path), normalize(field, draft[field.key])))
    .map((field) => ({ op: 'set', path: field.path, value: normalize(field, draft[field.key]) }))
}
