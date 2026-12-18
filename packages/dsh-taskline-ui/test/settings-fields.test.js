import assert from 'node:assert/strict'
import test from 'node:test'

import { FIELDS, SECTIONS, draftOf, opsOf } from '../src/client/settings-fields.js'
import { en, zh } from '../src/client/settings-locales.js'

// The settings page derives everything from the SECTIONS table, so the table
// is the whole contract: its paths must stay the ones the host schema knows,
// its locale keys must exist in both dictionaries, and the draft/save pair
// must round-trip without inventing writes.
//
// The table is the 0.2.0 one with the 0.3.0 tasks group: Timeline owns task
// hierarchy, so nesting.maxDepth is gone, and the two 0.3.0 switches replace
// it beside the per-turn state row.

const PATHS = [
  ['compress', 'maxContextLimit'], ['compress', 'emergencyThresholdPercent'], ['compress', 'nudgeGrowthTokens'], ['compress', 'minPressureBenefitTokens'], ['compress', 'requireUsageSampleForPressure'], ['compress', 'maxEstimateHoldRounds'],
  ['compress', 'tiers'], ['compress', 'tierNudgeTokens', 't1'], ['compress', 'tierNudgeTokens', 't2'], ['compress', 'tierNudgeTokens', 't3'], ['compress', 'tier2Trigger'], ['compress', 'tier3Trigger'],
  ['compress', 'preserveRecentMessages'], ['compress', 'preserveRecentTokens'], ['compress', 'protectedTools'], ['compress', 'protectedLatestTools'], ['compress', 'protectedUserPatterns'], ['compress', 'neverPreserveRecentTools'],
  ['compress', 'minCompressRangeChars'], ['compress', 'minSummaryLength'], ['compress', 'maxSummaryLength'], ['compress', 'hardRatio'],
  ['compress', 'ccr', 'enabled'], ['compress', 'ccr', 'minToolTokens'], ['compress', 'ccr', 'maxHeadChars'], ['compress', 'ccr', 'retrieveInlineTokens'],
  ['compress', 'absorb', 'enabled'], ['compress', 'absorb', 'minToolTokens'], ['compress', 'absorb', 'contextThresholdPct'],
  ['compress', 'nudgeModelDecided'], ['compress', 'nudgeDecisionMaxTokens'], ['compress', 'requireNudge'], ['compress', 'postComPressTail'], ['compress', 'blockOps'],
  ['fold', 'maxBatchTokens'], ['fold', 'engineFillsGaps'],
  ['recall', 'maxTokens'], ['tasks', 'guard'], ['tasks', 'autoEnableTimeline'], ['state', 'everyTurn'],
]

test('the table carries every settings path the host schema exposes, once each', () => {
  const keys = FIELDS.filter((field) => field.kind !== 'note').map((field) => field.key)
  assert.deepEqual(new Set(keys).size, keys.length, 'duplicate field keys')
  assert.deepEqual(FIELDS.filter((field) => field.path !== undefined).map((field) => field.path), PATHS)
  assert.equal(FIELDS.some((field) => (field.path ?? []).includes('maxDepth')), false, 'nesting.maxDepth is not a 0.3.0 setting')
})

test('every label, hint and section title exists in both dictionaries', () => {
  const missing = []
  const check = (key) => {
    if (!(key in en)) missing.push(`en:${key}`)
    if (!(key in zh)) missing.push(`zh:${key}`)
  }
  for (const section of SECTIONS) check(`settings.${section.id}`)
  for (const field of FIELDS) {
    check(`settings.${field.key}`)
    if (field.hint !== undefined) check(`settings.${field.hint}`)
  }
  assert.deepEqual(missing, [], 'locale keys missing')
})

test('both settings dictionaries carry the same keys and English has no Chinese', () => {
  assert.deepEqual(Object.keys(en).filter((key) => !(key in zh)), [], 'keys only in en')
  assert.deepEqual(Object.keys(zh).filter((key) => !(key in en)), [], 'keys only in zh')
  const CJK = /[\u4e00-\u9fff]/
  assert.deepEqual(Object.entries(en).filter(([, value]) => CJK.test(value)).map(([key]) => key), [], 'Chinese in en')
  assert.equal('settings.tasksGuard' in zh, true)
  assert.notEqual(zh['settings.guard'], zh['settings.tasksGuard'], 'the discipline guard has its own label')
})

test('a full snapshot round-trips to no ops; an edit produces exactly its one op', () => {
  const setAt = (object, path, value) => {
    const last = path.at(-1)
    let node = object
    for (const key of path.slice(0, -1)) node = node[key] ?? (node[key] = {})
    node[last] = value
  }
  // A store that holds every default (what the settings service returns once
  // the panel has saved once) round-trips without inventing a write.
  const full = {}
  for (const field of FIELDS) if (field.path !== undefined) setAt(full, field.path, field.fallback)
  const draft = draftOf(full)
  assert.deepEqual(opsOf(draft, full), [], 'untouched draft must not write')

  // A store missing fields (never saved): the panel displays the fallbacks,
  // and saving materializes exactly those — the fields present in the store
  // are only written when the draft changed (review #80).
  const stored = { compress: { maxContextLimit: 0.8, ccr: { enabled: false } }, fold: { maxBatchTokens: 120000 } }
  const partialDraft = draftOf(stored)
  assert.equal(partialDraft.band, 0.8)
  assert.equal(partialDraft.ccrOn, false)
  assert.equal(partialDraft.maxBatch, 120000)
  assert.equal(partialDraft.neverPreserve, 'recall, read, bash', 'the neverPreserve fallback lists the default tools')
  const present = new Set(['compress.maxContextLimit', 'compress.ccr.enabled', 'fold.maxBatchTokens'])
  // Three list fields default to an empty array, and an absent field compares
  // equal to [] (the JSON compare review #80 chose) — they are not written.
  const emptyByDefault = 3
  const materialized = opsOf(partialDraft, stored).filter((op) => !present.has(op.path.join('.')))
  assert.equal(materialized.length, PATHS.length - present.size - emptyByDefault, 'every absent field with a non-empty default is written at its fallback')

  partialDraft.growth = 60000
  partialDraft.patterns = 'todo, search'
  const ops = opsOf(partialDraft, stored)
  assert.deepEqual(ops.filter((op) => op.path.join('.') === 'compress.nudgeGrowthTokens'), [{ op: 'set', path: ['compress', 'nudgeGrowthTokens'], value: 60000 }])
  assert.deepEqual(ops.filter((op) => op.path.join('.') === 'compress.protectedUserPatterns'), [{ op: 'set', path: ['compress', 'protectedUserPatterns'], value: ['todo', 'search'] }])
  assert.equal(ops.filter((op) => present.has(op.path.join('.'))).length, 0, 'a field present in the store is only written when its draft changed')
})

test('an empty snapshot falls back to the defaults for every field', () => {
  const draft = draftOf({})
  assert.equal(draft.band, 0.75)
  assert.equal(draft.emergency, 0.95)
  assert.equal(draft.tasksGuard, true)
  assert.equal(draft.autoEnableTimeline, true)
  assert.equal(draft.everyTurn, false)
  assert.equal(draft.protectedTools, '')
})

test('toggling a switch on the tasks group writes only that path', () => {
  // A full stored snapshot, so only the edited field produces an op.
  const stored = { compress: {}, fold: {}, recall: {}, state: {}, tasks: {} }
  for (const field of FIELDS) {
    if (field.path === undefined) continue
    const last = field.path.at(-1)
    let node = stored
    for (const key of field.path.slice(0, -1)) node = node[key] ?? (node[key] = {})
    node[last] = field.fallback
  }
  const draft = draftOf(stored)
  draft.tasksGuard = false
  assert.deepEqual(opsOf(draft, stored), [{ op: 'set', path: ['tasks', 'guard'], value: false }])
})
