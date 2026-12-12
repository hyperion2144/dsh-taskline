import test from 'node:test'
import assert from 'node:assert/strict'

import { foldTaskEvents, validateEvent } from '../src/model/index.js'
import { FORCED_KIND, pressureLines, retainUnits } from '../src/units/index.js'
import { tasklineWire } from '../src/projection/index.js'

const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })

test('billion-context lines: the bands on the window, a flat growth step with its floor, per-tier masses, the hard wall, and a setting wins', () => {
  // A 1M window: bands at 75/70/95%, hard at min(85%, 95%), flat step 50k with its 22.5k floor.
  const wide = pressureLines({ contextWindow: 1_000_000 })
  assert.deepEqual(wide, {
    contextWindow: 1_000_000, usableWindow: null,
    bandTokens: 750_000, escalationTokens: 700_000, emergencyTokens: 950_000,
    hardTokens: 850_000, stepTokens: 50_000, growthFloorTokens: 22_500,
    tierTokens: { 1: 50_000, 2: 75_000, 3: 75_000 },
    minBenefit: 10_000, minCompressChars: 5000, minSummaryChars: 50, maxSummaryChars: 20_000, maxUnitChars: 40_000,
  })
  // A 200k window: the benefit floor of max(5000, 1%).
  const small = pressureLines({ contextWindow: 200_000 })
  assert.deepEqual([small.bandTokens, small.hardTokens, small.stepTokens, small.minBenefit], [150_000, 170_000, 50_000, 5000])
  // The hard line never passes 95% of what a request can fill: the bands always fire first.
  const walled = pressureLines({ contextWindow: 200_000, usableWindow: 134_464 })
  assert.equal(walled.hardTokens, Math.min(170_000, Math.round(134_464 * 0.95)))
  // An explicit step and a per-tier threshold win over the derived defaults.
  const set = pressureLines({ contextWindow: 200_000, settings: { compress: { nudgeGrowthTokens: 30_000, hardRatio: 0.9, tierNudgeTokens: { t2: 40_000 } } } })
  assert.deepEqual([set.stepTokens, set.hardTokens, set.tierTokens[1], set.tierTokens[2], set.tierTokens[3]], [30_000, 180_000, 30_000, 40_000, 45_000])
  assert.equal(set.growthFloorTokens, Math.max(20_000, Math.round(0.45 * 30_000)))
  // minPressureBenefitTokens: 1 disables the floor, a number sets it.
  assert.equal(pressureLines({ contextWindow: 200_000, settings: { compress: { minPressureBenefitTokens: 1 } } }).minBenefit, 0)
  assert.equal(pressureLines({ contextWindow: 200_000, settings: { compress: { minPressureBenefitTokens: 8000 } } }).minBenefit, 8000)
  // Without a window nothing can be decided.
  assert.deepEqual(pressureLines({ contextWindow: null }), {
    contextWindow: null, usableWindow: null, bandTokens: null, emergencyTokens: null, escalationTokens: null,
    hardTokens: null, stepTokens: null, growthFloorTokens: null, tierTokens: null, minBenefit: null,
    minCompressChars: null, minSummaryChars: null, maxSummaryChars: null, maxUnitChars: null,
  })
})

/** positions 0..n-1 as seqs 1..n; the first is the system head. */
function surface({ count, size = 10, balancedAfter = () => true, balancedBefore = () => true }) {
  const nodes = Array.from({ length: count }, (_, index) => index + 1)
  const heads = nodes.map((_, index) => index === 0)
  const tokens = nodes.map(() => size)
  const titleOf = (taskId) => ({ 't-1': 'task one', 't-2': 'task two' })[taskId]
  const excerptAt = () => '「earlier」'
  return { nodes, heads, tokens, titleOf, excerptAt, isBalancedAfter: balancedAfter, isBalancedBefore: balancedBefore }
}

const unit = (id, fromPos, toPos, extra = {}) => ({ id, kind: 'task', taskId: id, title: id, fromSeq: fromPos + 1, toSeq: toPos + 1, fromPos, toPos, tokens: (toPos - fromPos + 1) * 10, ...extra })

test('the forced fold offers everything before the retain window, as units that tile the span', () => {
  const s = surface({ count: 10 })
  const taskAt = [null, 't-1', 't-1', 't-1', 't-1', 't-1', 't-1', 't-1', 't-2', 't-2']
  // The retain window is 16% of 125 tokens = 20 tokens: the last two positions stay.
  const span = retainUnits({ ...s, taskAt, units: [unit('t-1', 2, 3)], level: 'share', contextWindow: 125 })
  assert.deepEqual([span.from, span.to, span.keepFrom], [1, 7, 8])
  // The closed task inside keeps its id; what no unit covers becomes a forced unit
  // under the task that covers it, with that task's title.
  assert.deepEqual(span.units.map((entry) => [entry.id, entry.kind, entry.taskId, entry.fromPos, entry.toPos, entry.tokens]), [
    ['forced-2', FORCED_KIND, 't-1', 1, 1, 10],
    ['t-1', 'task', 't-1', 2, 3, 20],
    ['forced-5', FORCED_KIND, 't-1', 4, 7, 40],
  ])
  assert.equal(span.units[0].title, 'task one')
  // Unattributed content takes its excerpt as the title.
  const loose = retainUnits({ ...s, taskAt: taskAt.map(() => null), units: [], level: 'share', contextWindow: 125 })
  assert.deepEqual(loose.units.map((entry) => [entry.id, entry.taskId, entry.title]), [['forced-2', null, '「earlier」']])
  // The end moves back to a boundary a replacement may end at.
  const unbalanced = surface({ count: 10, balancedAfter: (seq) => seq !== 8 })
  assert.equal(retainUnits({ ...unbalanced, taskAt, units: [], level: 'share', contextWindow: 125 }).to, 6)
  // Nothing may start where a tool pair is open.
  const closedStart = surface({ count: 10, balancedBefore: (position) => position !== 1 })
  assert.equal(retainUnits({ ...closedStart, taskAt, units: [], level: 'share', contextWindow: 125 }).from, 2)
})

test('the head of the latest turn never folds by force: the span ends before it or starts after it', () => {
  const s = surface({ count: 10 })
  const taskAt = new Array(10).fill('t-1')
  // 16% of 125 tokens = 20 tokens: positions 8..9 stay. The head of the latest turn is positions 6..7: the span ends before it.
  const before = retainUnits({ ...s, taskAt, units: [], level: 'share', contextWindow: 125, headGroupFrom: 6, headGroupTo: 7 })
  assert.deepEqual([before.from, before.to, before.keepFrom], [1, 5, 8])
  assert.deepEqual(before.units.map((entry) => [entry.fromPos, entry.toPos]), [[1, 5]])
  // A head at the start of the surface, system row included: the span starts after it.
  const after = retainUnits({ ...s, taskAt, units: [], level: 'share', contextWindow: 125, headGroupFrom: 0, headGroupTo: 3 })
  assert.deepEqual([after.from, after.to], [4, 7])
  // A head that leaves nothing to fold: no span.
  assert.equal(retainUnits({ ...s, taskAt, units: [], level: 'share', contextWindow: 125, headGroupFrom: 1, headGroupTo: 7 }), null)
  // The last resort keeps it too: a head that is all there is to fold offers nothing.
  assert.equal(retainUnits({ ...s, taskAt, units: [], level: 'recent', headGroupFrom: 1, headGroupTo: 3 }), null)
  // Behind the head the last resort folds on.
  const recent = retainUnits({ ...surface({ count: 12 }), taskAt: new Array(12).fill('t-1'), units: [], level: 'recent', headGroupFrom: 1, headGroupTo: 1 })
  assert.deepEqual([recent.from, recent.to], [2, 3])
  // No head given: everything before the window folds.
  assert.equal(retainUnits({ ...s, taskAt, units: [], level: 'share', contextWindow: 125 }).to, 7)
})

test('a block of tool calls the retain boundary runs through folds whole, once a cut behind it exists', () => {
  // Positions 6..9 are one block of tool calls — no cut inside it — behind the head 0..5.
  const closedOnlyBeforeTheBlockAndAtItsEnd = (seq) => seq <= 6 || seq === 10
  // The block ends at the last node: the last node stays, so nothing folds yet.
  assert.equal(retainUnits({ ...surface({ count: 10, balancedAfter: closedOnlyBeforeTheBlockAndAtItsEnd }), taskAt: new Array(10).fill('t-1'), units: [], level: 'share', contextWindow: 125, headGroupFrom: 0, headGroupTo: 5 }), null)
  // One node behind the block: the first balanced cut behind the boundary is its end, and the block folds whole.
  const span = retainUnits({ ...surface({ count: 11, balancedAfter: closedOnlyBeforeTheBlockAndAtItsEnd }), taskAt: new Array(11).fill('t-1'), units: [], level: 'share', contextWindow: 125, headGroupFrom: 0, headGroupTo: 5 })
  assert.deepEqual([span.from, span.to, span.keepFrom], [6, 9, 9])
  assert.deepEqual(span.units.map((entry) => [entry.fromPos, entry.toPos]), [[6, 9]])
  // With content in front of the block, that folds when it reaches the goal; otherwise the block goes with it.
  const ahead = retainUnits({ ...surface({ count: 11, balancedAfter: (seq) => seq <= 6 || seq === 10 }), taskAt: new Array(11).fill('t-1'), units: [], level: 'share', contextWindow: 125, headGroupFrom: 0, headGroupTo: 0 })
  assert.deepEqual([ahead.from, ahead.to], [1, 5])
  const whole = retainUnits({ ...surface({ count: 11, balancedAfter: (seq) => seq <= 6 || seq === 10 }), taskAt: new Array(11).fill('t-1'), units: [], level: 'share', contextWindow: 125, headGroupFrom: 0, headGroupTo: 0, needTokens: 100 })
  assert.deepEqual([whole.from, whole.to], [1, 9])
})

test('the recent level keeps only the last positions; a surface inside the retain window offers nothing', () => {
  const s = surface({ count: 10 })
  const taskAt = s.nodes.map(() => 't-2')
  const recent = retainUnits({ ...s, taskAt, units: [], level: 'recent' })
  assert.deepEqual([recent.from, recent.to, recent.keepFrom], [1, 1, 2])
  // Without a window the share level falls back to the recent one.
  assert.deepEqual(retainUnits({ ...s, taskAt, units: [], level: 'share', contextWindow: null }), recent)
  // Everything fits in the retain window: nothing to fold.
  assert.equal(retainUnits({ ...s, taskAt, units: [], level: 'share', contextWindow: 1_000_000 }), null)
  assert.equal(retainUnits({ ...surface({ count: 2 }), taskAt: [null, 't-2'], units: [], level: 'recent' }), null)
  assert.equal(retainUnits({ ...surface({ count: 1 }), taskAt: [null], units: [], level: 'recent' }), null)
})

test('a span of bare checkpoints alone has nothing left to fold', () => {
  const s = surface({ count: 10 })
  const taskAt = new Array(10).fill('t-1')
  // Positions 1..7 would fold; all checkpoints and no unit inside, nothing does.
  assert.equal(retainUnits({ ...s, taskAt, units: [], level: 'share', contextWindow: 125, checkpoints: [1, 2, 3, 4, 5, 6, 7] }), null)
  // A checkpoint next to content folds with it.
  assert.deepEqual(retainUnits({ ...s, taskAt, units: [], level: 'share', contextWindow: 125, checkpoints: [1] }).units.map((entry) => [entry.fromPos, entry.toPos]), [[1, 7]])
})

test('forced units are cut where a tool pair closes, and a unit nested in another is summarized once', () => {
  const s = surface({ count: 10 })
  const taskAt = s.nodes.map(() => 't-2')
  // 25 tokens a piece over positions 1..7: three pieces.
  const cut = retainUnits({ ...s, taskAt, units: [], level: 'share', contextWindow: 125, maxUnitTokens: 25 })
  assert.deepEqual(cut.units.map((entry) => [entry.fromPos, entry.toPos, entry.tokens]), [[1, 3, 30], [4, 6, 30], [7, 7, 10]])
  // Ends at seq 4 and seq 7 are closed: the first piece grows past the cap to seq 5.
  const locked = surface({ count: 10, balancedAfter: (seq) => seq !== 4 && seq !== 7 })
  assert.deepEqual(retainUnits({ ...locked, taskAt, units: [], level: 'share', contextWindow: 125, maxUnitTokens: 25 }).units.map((entry) => [entry.fromSeq, entry.toSeq, entry.tokens]), [[2, 5, 40], [6, 8, 30]])
  // A large tool result the exempt rule offers inside its own task is nested: the task folds, once.
  const nested = retainUnits({ ...s, taskAt, units: [unit('t-1', 2, 5), unit('tool-4', 3, 3, { kind: 'tool-result' })], level: 'share', contextWindow: 125 })
  assert.deepEqual(nested.units.map((entry) => entry.id), ['forced-2', 't-1', 'forced-7'])
  // A unit the cut runs through stays with the normal plan: its part inside folds as a forced unit.
  const straddling = retainUnits({ ...s, taskAt, units: [unit('t-1', 5, 9)], level: 'share', contextWindow: 125 })
  assert.deepEqual(straddling.units.map((entry) => entry.id), ['forced-2'])
})

test('a prune is a taskline record: validated, listed under its task, and on the wire', () => {
  assert.doesNotThrow(() => validateEvent({ op: 'prune', atSeq: 50, seq: 30, taskId: 't-1', tool: 'read', before: 20000, after: 5200 }))
  assert.throws(() => validateEvent({ op: 'prune', atSeq: 50 }), /prune.seq is required/)
  assert.throws(() => validateEvent({ op: 'prune', atSeq: 50, seq: 'x' }), /prune.seq is required/)
  assert.throws(() => validateEvent({ op: 'prune', atSeq: 50, seq: 30, taskId: 'nope' }), /invalid prune taskId/)
  assert.throws(() => validateEvent({ op: 'prune', atSeq: 50, seq: 30, before: 'many' }), /prune.before must be a number/)
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(2) } },
    { op: 'prune', atSeq: 50, seq: 30, taskId: 't-1', tool: 'read', before: 20000, after: 5200 },
    { op: 'prune', atSeq: 60, seq: 40 },
  ])
  assert.deepEqual(tree.issues, [])
  assert.deepEqual(tree.prunes, [
    { seq: 30, taskId: 't-1', tool: 'read', before: 20000, after: 5200, atSeq: 50 },
    { seq: 40, taskId: null, tool: null, before: null, after: null, atSeq: 60 },
  ])
  // A pruned result does not fold its task, and does not count as a fold.
  assert.equal(tree.tasks.get('t-1').foldState, 'none')
  assert.equal(tree.folds.length, 0)
  const wire = tasklineWire([
    { op: 'prune', atSeq: 50, seq: 30, taskId: 't-1', tool: 'read', before: 20000, after: 5200 },
    { op: 'prune', atSeq: 60, seq: 40 },
  ])
  assert.deepEqual(wire.prunes.map((entry) => entry.seq), [40, 30])
  assert.deepEqual(tasklineWire([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(2) } }]).prunes, [])
})

test('a truncated unit is recorded as such, and rejected when the flag is not a boolean', () => {
  const base = { op: 'fold', by: 'engine', atSeq: 61, tokens: 5000, afterTokens: 400, summary: 's', compactionId: 'c1', unit: { id: 't-1#2', kind: 'task-segment', taskId: 't-1', fromSeq: 2, toSeq: 29 } }
  assert.doesNotThrow(() => validateEvent({ ...base, unit: { ...base.unit, truncated: true } }))
  assert.throws(() => validateEvent({ ...base, unit: { ...base.unit, truncated: 'yes' } }), /unit truncated must be a boolean/)
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(2) } },
    { ...base, unit: { ...base.unit, truncated: true } },
  ])
  assert.equal(tree.folds[0].units[0].truncated, true)
  assert.equal(tasklineWire([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(2) } }, { ...base, unit: { ...base.unit, truncated: true } }]).folds[0].units[0].truncated, true)
  // The forced span is a unit kind of its own.
  assert.doesNotThrow(() => validateEvent({ ...base, unit: { id: 'forced-8', kind: FORCED_KIND, fromSeq: 8, toSeq: 9 } }))
})

