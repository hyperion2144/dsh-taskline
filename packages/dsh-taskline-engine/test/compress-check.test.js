import test from 'node:test'
import assert from 'node:assert/strict'

import { pressureLines, unitIndex } from 'dsh-taskline-core/units'

import { checkCompress } from '../src/host/compress-check.js'

const units = [
  { id: 't-1', kind: 'task', taskId: 't-1', title: 'one', fromSeq: 8, toSeq: 30, tokens: 27_000 },
  { id: 't-2', kind: 'task', taskId: 't-2', title: 'two', fromSeq: 32, toSeq: 44, tokens: 600 },
  { id: 't-3', kind: 'task', taskId: 't-3', title: 'three', fromSeq: 46, toSeq: 60, tokens: 900 },
  { id: 't-4', kind: 'gap', taskId: null, title: null, fromSeq: 62, toSeq: 70, tokens: 5000 },
]
const index = unitIndex({ units, refoldGroups: [] })
const lines = pressureLines({ contextWindow: 200_000, settings: { pressure: {} } })
const priceOf = (unit) => unit.tokens
const summary = (length) => 's'.repeat(length)
const oversized = [
  { taskId: 't-9', kind: 'task', title: 'big', fromSeq: 100, toSeq: 200, chars: 50_000 },
  { taskId: null, kind: 'gap', title: 'run', fromSeq: 300, toSeq: 400, chars: 90_000 },
]
const check = (requested, { lines: given = lines, priceOf: price = priceOf, maxUnitChars, oversized: over = oversized } = {}) =>
  checkCompress({ requested, index, lines: given, priceOf: price, maxUnitChars, oversized: over })
const ids = (result) => result.accepted.map((item) => item.unit.id)
const reasons = (result) => result.rejected.map((entry) => entry.unitId)

test('a call is accepted whole: every unit foldable, every summary within the length limits, enough content in all', () => {
  const result = check([{ unitId: 't-1', summary: summary(50) }, { unitId: 't-4', summary: summary(20_000) }])
  assert.deepEqual(ids(result), ['t-1', 't-4'])
  assert.deepEqual(result.rejected, [])
  // A summary is trimmed, and never compared with its unit: one longer than a small unit still folds.
  const [first] = result.accepted
  assert.equal(first.summary.length, 50)
  const long = check([{ unitId: 't-2', summary: summary(2000) }, { unitId: 't-1', summary: summary(80) }])
  assert.deepEqual(ids(long), ['t-2', 't-1'])
  // An alias the nudge used before a fold resolves to the same unit.
  assert.deepEqual(ids(check([{ unitId: 't-1#8', summary: summary(60) }, { unitId: 't-4', summary: summary(60) }])), ['t-1', 't-4'])
})

test('a unit turned away is reported by itself; the units that passed still fold', () => {
  const result = check([{ unitId: 't-1', summary: summary(200) }, { unitId: 'nope', summary: summary(200) }])
  // Per-unit (ADR 0021): one bad name never keeps the rest of the call from folding.
  assert.deepEqual(ids(result), ['t-1'])
  assert.deepEqual(reasons(result), ['nope'])
  assert.match(result.rejected[0].reason, /not foldable now/)
  // A name the plan no longer lists resolves by the seq it carries (a unit is never cut).
  const gone = check([{ unitId: 't-99#8', summary: summary(200) }])
  assert.deepEqual(ids(gone), ['t-1'])
  // A name with nothing behind it at all stays rejected.
  const unknown = check([{ unitId: 'zzz', summary: summary(200) }])
  assert.deepEqual([unknown.accepted, reasons(unknown)], [[], ['zzz']])
})

test('a unit over the ceiling is turned away with the split instruction, and the rest fold', () => {
  const big = [{ id: 't-9', kind: 'task', taskId: 't-9', title: 'huge', fromSeq: 80, toSeq: 99, tokens: 40000, chars: 50000 }]
  const bigIndex = unitIndex({ units: [...units, ...big], refoldGroups: [] })
  const result = checkCompress({
    requested: [{ unitId: 't-9', summary: summary(200) }, { unitId: 't-1', summary: summary(200) }],
    index: bigIndex,
    lines,
    priceOf: (unit) => unit.chars ?? unit.tokens,
    maxUnitChars: 40_000,
  })
  assert.deepEqual(result.accepted.map((item) => item.unit.id), ['t-1'])
  assert.deepEqual(result.rejected.map((entry) => entry.unitId), ['t-9'])
  assert.match(result.rejected[0].reason, /50000 characters, over the 40000/)
  assert.match(result.rejected[0].reason, /split/)
})

test('a summary runs from 50 to 20000 characters; the reason says how long the one sent is', () => {
  const short = check([{ unitId: 't-1', summary: 'too short' }])
  assert.deepEqual(reasons(short), ['t-1'])
  assert.match(short.rejected[0].reason, /9 characters/)
  assert.match(short.rejected[0].reason, /50/)
  assert.match(short.rejected[0].reason, /20000/)
  // Whitespace does not count; 50 trimmed characters do.
  assert.deepEqual(ids(check([{ unitId: 't-1', summary: `  ${summary(50)}  ` }, { unitId: 't-4', summary: summary(50) }])), ['t-1', 't-4'])
  assert.deepEqual(reasons(check([{ unitId: 't-1', summary: `   ${summary(49)}` }])), ['t-1'])
  // A summary that is present but not a string is still the model's to fix.
  assert.deepEqual(reasons(check([{ unitId: 't-1', summary: 7 }])), ['t-1'])
  // No summary at all is refused: a fold needs a summary to stand in for the range.
  assert.deepEqual(reasons(check([{ unitId: 't-1' }])), ['t-1'])

  const long = check([{ unitId: 't-1', summary: summary(20_001) }])
  assert.deepEqual(reasons(long), ['t-1'])
  assert.match(long.rejected[0].reason, /20001 characters/)
})

test('the marker an earlier version left in a call is not a summary: it is refused with the reason', () => {
  const result = check([{ unitId: 't-1', summary: '[folded: not a summary — write a new one for each unit you fold]' }])
  assert.deepEqual(reasons(result), ['t-1'])
  assert.equal(result.rejected[0].reason, 'the summary you sent is the [folded] marker an earlier version of taskline left in a call, not a summary. This unit is NOT folded yet: call compress again and write a new summary for it, as the summary spec describes')
})

test('one call folds at least minCompressRangeChars of content: small units are combined into it', () => {
  // 600 characters alone is under it; the reason names the total and the minimum.
  const small = check([{ unitId: 't-2', summary: summary(80) }])
  assert.deepEqual([small.accepted, reasons(small)], [[], ['t-2']])
  assert.match(small.rejected[0].reason, /600 chars in all, under the minimum of 5000/)
  // Two small ones together clear it: 2500 characters each, 5000 in all.
  assert.deepEqual(ids(check([{ unitId: 't-2', summary: summary(80) }, { unitId: 't-3', summary: summary(80) }], { priceOf: () => 2500 })), ['t-2', 't-3'])
  // Exactly at the minimum is enough.
  assert.deepEqual(ids(check([{ unitId: 't-2', summary: summary(80) }, { unitId: 't-3', summary: summary(80) }], { priceOf: (unit) => (unit.id === 't-2' ? 4999 : 1) })), ['t-2', 't-3'])
  // Without a window the minimum is not known: nothing is asked for it.
  const unknown = pressureLines({ contextWindow: null })
  assert.deepEqual(ids(check([{ unitId: 't-2', summary: summary(80) }], { lines: unknown })), ['t-2'])
  assert.deepEqual(ids(check([{ unitId: 't-2', summary: summary(80) }], { priceOf: () => 6000 })), ['t-2'])
})



test('any foldable unit may fold while a nudge is out: the recommended-set guard is gone (ADR 0015)', () => {
  // An older unit on its own goes through: what to fold is the model's call.
  assert.deepEqual(ids(check([{ unitId: 't-1', summary: summary(80) }])), ['t-1'])
})

test('a name that misses the index but is an over-ceiling unit gets the split path, not "not foldable now" (review #84)', () => {
  const result = check([{ unitId: 't-9', summary: summary(50) }, { unitId: 'gap-300', summary: summary(50) }], { maxUnitChars: 40_000 })
  assert.deepEqual(ids(result), [])
  assert.deepEqual(reasons(result), ['t-9', 'gap-300'])
  assert.match(result.rejected[0].reason, /split the task/)
  assert.match(result.rejected[1].reason, /claim part of it as a task/)
  // A name that is neither foldable nor over the ceiling keeps the plain reason.
  const unknown = check([{ unitId: 't-404', summary: summary(50) }])
  assert.match(unknown.rejected[0].reason, /not foldable now/)
})
