import test from 'node:test'
import assert from 'node:assert/strict'

import { foldTaskEvents } from '../src/model/index.js'
import { planUnits, protectedWindow } from '../src/units/index.js'

const B = (anchorSeq) => ({ atSeq: 1, anchorSeq })

const EVENTS = {
  system: () => ({ type: 'system/message', data: {} }),
  user: () => ({ type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'hi' }] } }),
  assistant: () => ({ type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] } } }),
  result: () => ({ type: 'tool/result', data: { message: { role: 'tool', content: [{ type: 'text', text: 'x'.repeat(2000) }] } } }),
  checkpoint: () => ({ type: 'user/message', data: { role: 'user', source: { kind: 'compact-checkpoint' } }, sourceEventSeqs: [1] }),
}

/** A session laid out as positions 0..n-1 with one event each; 300 tokens per position. */
function fixture({ layout, tokens = 300, turnsPerPosition, openTurn = null, tree = foldTaskEvents([]), limits, config, isBalancedBefore = () => true, isBalancedAfter, events = {} }) {
  const nodes = layout.map((_, index) => index + 1)
  const plan = planUnits({
    tree,
    nodes,
    tokensOf: () => tokens,
    eventOf: (seq) => events[seq] ?? EVENTS[layout[seq - 1]](),
    positionOf: (seq) => nodes.indexOf(seq),
    turns: turnsPerPosition ?? layout.map(() => 1),
    openTurn,
    toolNameAt: (position) => (layout[position] === 'result' ? 'read' : null),
    isBalancedBefore,
    ...(isBalancedAfter === undefined ? {} : { isBalancedAfter }),
    limits,
    config,
  })
  return { ...plan, nodes }
}

test('protected window: whole open task, then current turn, then a fixed count', () => {
  assert.deepEqual(protectedWindow({ length: 50, openRootStart: 10, openRootTokens: 100, openTurnStart: 40, openTurnTokens: 20 }), { protectedFrom: 10, level: 'task' })
  assert.deepEqual(protectedWindow({ length: 50, openRootStart: 10, openRootTokens: 100000, openTurnStart: 40, openTurnTokens: 20 }), { protectedFrom: 40, level: 'turn' })
  assert.deepEqual(protectedWindow({ length: 50, openRootStart: null, openRootTokens: 0, openTurnStart: 40, openTurnTokens: 100000 }), { protectedFrom: 42, level: 'count' })
  assert.deepEqual(protectedWindow({ length: 50, openRootStart: null, openRootTokens: 0, openTurnStart: null, openTurnTokens: 0 }), { protectedFrom: 42, level: 'count' })
})

test('a closed task is one unit and the messages around it are gap units', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user']
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'work', start: B(3) } },
    { op: 'close', id: 't-1', atSeq: 4, status: 'done', end: B(4) },
  ])
  const { units, protectedFrom, level } = fixture({ layout, tree, limits: { recentCount: 2 } })
  assert.equal(level, 'count')
  assert.equal(protectedFrom, 8)
  assert.deepEqual(units.map((unit) => [unit.id, unit.kind, unit.fromSeq, unit.toSeq]), [
    ['gap-2', 'gap', 2, 2],
    ['t-1', 'task', 3, 4],
    ['gap-5', 'gap', 5, 8],
  ])
})

test('an open root task is protected as a whole while it is small', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user']
  const tree = foldTaskEvents([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'open', start: B(5) } }])
  const { units, level, protectedFrom } = fixture({ layout, tree })
  assert.equal(level, 'task')
  assert.equal(protectedFrom, 4)
  assert.deepEqual(units.map((unit) => [unit.id, unit.toSeq]), [['gap-2', 4]])
})

test('an oversized open task exposes its closed turns as partial units', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant']
  const tree = foldTaskEvents([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'big', start: B(2) } }])
  const { units, level } = fixture({ layout, tree, turnsPerPosition: [null, 1, 1, 2, 2, 3, 3], openTurn: 3, limits: { openTaskTokens: 30 } })
  assert.equal(level, 'turn')
  assert.deepEqual(units.map((unit) => [unit.id, unit.kind, unit.taskId, unit.fromSeq, unit.toSeq]), [
    ['t-1#2', 'task-partial', 't-1', 2, 3],
    ['t-1#4', 'task-partial', 't-1', 4, 5],
  ])
})

test('a closed parent folds only its residual segments', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user']
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'parent', start: B(2) } },
    { op: 'create', task: { id: 't-1.1', parentTaskId: 't-1', title: 'child', start: B(4) } },
    { op: 'close', id: 't-1.1', atSeq: 4, status: 'done', end: B(5) },
    { op: 'close', id: 't-1', atSeq: 6, status: 'done', end: B(6) },
  ])
  const { units } = fixture({ layout, tree, limits: { recentCount: 2 } })
  assert.deepEqual(units.map((unit) => [unit.id, unit.kind, unit.fromSeq, unit.toSeq]), [
    ['t-1#2', 'task-segment', 2, 3],
    ['t-1.1', 'task', 4, 5],
    ['t-1#6', 'task-segment', 6, 6],
  ])
})

test('checkpoints split candidates and adjacent checkpoints become re-fold groups', () => {
  const layout = ['system', 'user', 'assistant', 'checkpoint', 'user', 'assistant', 'checkpoint', 'checkpoint', 'user', 'assistant']
  const { units, refoldGroups } = fixture({ layout, tokens: 1200, limits: { recentCount: 2 } })
  assert.deepEqual(units.map((unit) => [unit.id, unit.fromSeq, unit.toSeq]), [
    ['gap-2', 2, 3],
    ['gap-5', 5, 6],
  ])
  assert.deepEqual(refoldGroups.map((group) => [group.id, group.fromSeq, group.toSeq]), [['fold-7', 7, 8]])
})

test('oversized units are cut at turn boundaries', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant']
  const { units } = fixture({
    layout,
    tokens: 100,
    turnsPerPosition: [null, 1, 1, 2, 2, 3, 3, 4, 4],
    openTurn: 4,
    config: { maxChunkTokens: 250 },
  })
  assert.deepEqual(units.map((unit) => [unit.id, unit.fromSeq, unit.toSeq]), [
    ['gap-2', 2, 3],
    ['gap-4', 4, 5],
    ['gap-6', 6, 7],
  ])
})

test('large exempt tool results fold inside the protected window as one balanced node', () => {
  const layout = ['system', 'user', 'assistant', 'result', 'user']
  const { units } = fixture({ layout, openTurn: 1, tokens: 5000 })
  const tool = units.find((unit) => unit.kind === 'tool-result')
  assert.deepEqual([tool.fromSeq, tool.toSeq, tool.title], [4, 4, '工具结果：read'])
  const unbalanced = fixture({ layout, openTurn: 1, tokens: 5000, isBalancedBefore: (position) => position !== 3 })
  assert.equal(unbalanced.units.some((unit) => unit.kind === 'tool-result'), false)
})

test('units below the minimum size are skipped', () => {
  const { units } = fixture({ layout: ['system', 'user', 'user'], tokens: 10 })
  assert.equal(units.length, 0)
})

test('re-fold groups run through leftovers too small to fold, but stop at foldable content', () => {
  const plan = (tokensOf) => planUnits({
    tree: foldTaskEvents([]),
    nodes: [1, 2, 3, 4, 5, 6],
    tokensOf,
    eventOf: (seq) => (seq === 1 ? { type: 'system/message', data: {} }
      : [2, 4, 5].includes(seq)
        ? { type: 'user/message', data: { role: 'user', source: { kind: 'compact-checkpoint' } }, sourceEventSeqs: [1] }
        : { type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'hi' }] } }),
    positionOf: (seq) => seq - 1,
    turns: [null, 1, 1, 1, 1, 1],
    openTurn: 1,
    limits: { recentCount: 1 },
  })
  const groups = (result) => result.refoldGroups.map((group) => [group.fromSeq, group.toSeq])
  // A tiny leftover between checkpoints (the close result, the create call) folds with the run.
  assert.deepEqual(groups(plan((seq) => (seq === 3 ? 10 : 1200))), [[2, 5]])
  // A leftover large enough to fold on its own stops the run; only the adjacent pair groups.
  assert.deepEqual(groups(plan((seq) => (seq === 3 ? 300 : 1200))), [[4, 5]])
  // A pair of small summaries is not worth another summarizer call.
  assert.deepEqual(groups(plan((seq) => (seq === 3 ? 10 : 500))), [])
})

test('an oversized open task keeps the task-partial kind even when its turn is chunked', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user']
  const tree = foldTaskEvents([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'big', start: B(2) } }])
  const { units } = fixture({
    layout,
    tree,
    tokens: 200,
    turnsPerPosition: [null, 1, 1, 1, 1, 1, 1, 1, 1, 2],
    openTurn: 2,
    limits: { openTaskTokens: 100 },
    config: { maxChunkTokens: 600 },
  })
  assert.ok(units.length >= 2)
  assert.ok(units.every((unit) => unit.kind === 'task-partial' && unit.taskId === 't-1'))
})

test('a start anchor shadowed by a fold relocates after the checkpoint, transitively through re-folds', async () => {
  const { planUnits } = await import('../src/units/index.js')
  const { positionOf } = await import('../src/attribution/index.js')
  // seq 3 was folded into checkpoint 7, which was re-folded into group checkpoint 9.
  const events = [
    { seq: 1, type: 'system/message', data: {} },
    { seq: 2, type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [] } },
    { seq: 3, type: 'assistant/message', data: { message: { role: 'assistant', content: [] } } },
    { seq: 4, type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [] } },
    { seq: 7, type: 'user/message', data: { role: 'user', source: { kind: 'compact-checkpoint' } }, sourceEventSeqs: [6, 7, 3] },
    { seq: 9, type: 'user/message', data: { role: 'user', source: { kind: 'compact-checkpoint' } }, sourceEventSeqs: [8, 9, 7] },
  ]
  const nodes = [1, 2, 9, 4]
  const session = { seq: 10, surface: { nodes }, snapshotEvents: () => events, eventAt: () => undefined }
  assert.equal(positionOf(session, 3, 'end'), 2)
  assert.equal(positionOf(session, 3, 'start'), 3)
  const tree = foldTaskEvents([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'folded away', start: B(3) } }])
  const plan = planUnits({
    tree,
    nodes,
    tokensOf: () => 500,
    eventOf: (seq) => events.find((event) => event.seq === seq),
    positionOf: (seq, edge) => positionOf(session, seq, edge),
    turns: [null, 1, 1, 2],
    openTurn: 2,
    limits: { recentCount: 1 },
  })
  // Nothing of the task remains: no task unit is planned for it.
  assert.equal(plan.units.some((unit) => unit.taskId === 't-1'), false)
})

test('an open root with a closed child exposes only its own positions as task-partial', () => {
  const nodes = [1, 2, 3, 4, 5, 6, 7]
  const user = (seq) => ({ type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: `u${seq}` }] } })
  const assistant = (seq) => ({ type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: `a${seq}` }] } } })
  const events = { 1: { type: 'system/message', data: {} }, 2: user(2), 3: assistant(3), 4: user(4), 5: assistant(5), 6: assistant(6), 7: user(7) }
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'root', start: B(2) } },
    { op: 'create', task: { id: 't-1.1', parentTaskId: 't-1', title: 'child', start: B(4) } },
    { op: 'close', id: 't-1.1', atSeq: 6, status: 'done', end: B(6) },
  ])
  const { units } = fixture({ layout: ['system', 'user', 'assistant', 'user', 'assistant', 'assistant', 'user'], tree, turnsPerPosition: [null, 1, 1, 1, 1, 1, 2], openTurn: 2, limits: { openTaskTokens: 100 }, events })
  const partial = units.filter((unit) => unit.kind === 'task-partial')
  const child = units.filter((unit) => unit.taskId === 't-1.1')
  assert.deepEqual(partial.map((unit) => [unit.fromSeq, unit.toSeq]), [[2, 3]])
  assert.deepEqual(child.map((unit) => [unit.fromSeq, unit.toSeq]), [[4, 6]])
  for (const left of units) for (const right of units) {
    if (left === right) continue
    assert.ok(left.toSeq < right.fromSeq || right.toSeq < left.fromSeq, `units overlap: ${left.id} and ${right.id}`)
  }
})

test('chunks never exceed maxChunkTokens when an earlier balanced boundary exists', () => {
  const nodes = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  const text = (seq) => ({ type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: `m${seq}` }] } })
  const events = Object.fromEntries(nodes.map((seq) => [seq, seq === 1 ? { type: 'system/message', data: {} } : text(seq)]))
  const { units } = fixture({ layout: nodes.map(() => 'user'), tokens: 10000, limits: { recentCount: 1 }, config: { maxChunkTokens: 30000 }, events, isBalancedAfter: (seq) => seq !== nodes[3] })
  const gap = units.filter((unit) => unit.taskId === null)
  assert.ok(gap.length >= 2)
  // A chunked gap is still a gap.
  assert.ok(gap.every((unit) => unit.kind === 'gap'))
  for (const unit of gap) {
    assert.ok(unit.tokens <= 30000, `${unit.id} has ${unit.tokens} tokens`)
    assert.notEqual(unit.toSeq, nodes[3])
  }
})

test('a planned task owns nothing: its span starts only when it is started', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user']
  const planned = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'planned', start: B(3), status: 'pending' } },
  ])
  const { units } = fixture({ layout, tree: planned, limits: { recentCount: 2 } })
  assert.ok(units.length > 0)
  assert.ok(units.every((unit) => unit.taskId === null), 'no unit belongs to the planned task')
  assert.ok(units.every((unit) => unit.kind === 'gap'))
  const started = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'started later', start: B(1), status: 'pending' } },
    { op: 'patch', id: 't-1', atSeq: 5, changes: { status: 'active', start: B(5) } },
    { op: 'close', id: 't-1', atSeq: 6, status: 'done', end: B(6) },
  ])
  const after = fixture({ layout, tree: started, limits: { recentCount: 2 } })
  assert.ok(after.units.some((unit) => unit.taskId === 't-1' && unit.fromSeq >= 5))
})

test('a task closed while never started is not a fold unit', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user']
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'working', start: B(2) } },
    { op: 'create', task: { id: 't-2', parentTaskId: null, title: 'never happens', start: B(3), status: 'pending' } },
    { op: 'close', id: 't-2', atSeq: 8, status: 'retired', end: B(3), neverStarted: true },
  ])
  const { units } = fixture({ layout, tree, limits: { recentCount: 2 } })
  assert.ok(units.every((unit) => unit.taskId !== 't-2'))
})

test('a lone tool result left after a close cannot become a unit; it waits for the gap behind it', () => {
  // Positions: 0 system, 1 user, 2 assistant(close call for t-1), 3 result(of that call), 4 user, 5 assistant.
  const layout = ['system', 'user', 'assistant', 'result', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant']
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'work', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 3, status: 'done', end: B(3) },
  ])
  // The close's result node (seq 4) is unbalanced on its own: its call is in seq 3.
  const balancedBefore = (index) => index !== 3
  const { units } = fixture({ layout, tree, limits: { recentCount: 6 }, isBalancedBefore: balancedBefore })
  assert.ok(units.every((unit) => unit.fromSeq !== 4), 'the lone result is never a unit start')
})

test('a task split by checkpoints gets a unique id per piece', () => {
  const layout = ['system', 'user', 'assistant', 'checkpoint', 'user', 'assistant', 'checkpoint', 'user', 'assistant', 'user']
  const events = { 4: { seq: 4, type: 'user/message', data: { role: 'user', source: { kind: 'compact-checkpoint' }, content: [] } }, 7: { seq: 7, type: 'user/message', data: { role: 'user', source: { kind: 'compact-checkpoint' }, content: [] } } }
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'split', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 9, status: 'done', end: B(9) },
  ])
  const { units } = fixture({ layout, tree, limits: { recentCount: 1 }, events })
  const ids = units.filter((unit) => unit.taskId === 't-1').map((unit) => unit.id)
  assert.ok(ids.length >= 2, `expected several pieces, got ${JSON.stringify(ids)}`)
  assert.equal(new Set(ids).size, ids.length, `ids must be unique: ${JSON.stringify(ids)}`)
  assert.ok(ids.every((id) => id.startsWith('t-1#')), `every piece carries its start seq: ${JSON.stringify(ids)}`)
})

test('a reopened task keeps its closed earlier segment as its own unit, not a gap', () => {
  // 0 system, 1 user, 2 assistant (t-1 first segment, closed at 3), 3 user, 4 assistant, 5 user (reopen), 6 assistant, 7 user, 8 assistant, 9 user
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user']
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'reopened', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 3, status: 'done', end: B(3) },
    { op: 'reopen', id: 't-1', atSeq: 6 },
    { op: 'patch', id: 't-1', atSeq: 6, changes: { status: 'active', start: B(6) } },
  ])
  const { units } = fixture({ layout, tree, limits: { recentCount: 3 } })
  const own = units.filter((unit) => unit.taskId === 't-1')
  assert.ok(own.length >= 1, 'the closed first segment is a unit of t-1')
  assert.ok(own.every((unit) => unit.kind === 'task-segment' && unit.id.startsWith('t-1#')))
  // Positions 3–4 belong to nobody (a gap), position 5 onward is the open segment.
  assert.ok(units.some((unit) => unit.kind === 'gap' && unit.fromSeq === 4))
})

test('a task closed by a tool call owns the call result too, so the pair folds with the task', () => {
  // 0 system, 1 user, 2 assistant (creates + closes t-1 through task_tasks), 3 result, 4 user, 5 assistant, ...
  const layout = ['system', 'user', 'assistant', 'result', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant']
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'via tool', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 3, status: 'done', end: B(3) },
  ])
  // The closing call lives in node seq 3 (position 2); its result is seq 4 (position 3).
  const isBalancedAfter = (seq) => seq !== 3
  const { units } = fixture({ layout, tree, limits: { recentCount: 2 }, isBalancedAfter })
  const own = units.find((unit) => unit.taskId === 't-1')
  assert.ok(own !== undefined, 'the task is a unit')
  assert.equal(own.toSeq, 4, 'the unit ends on the result node')
  assert.ok(!units.some((unit) => unit.kind === 'gap' && unit.fromSeq === 4), 'no gap starts on the orphaned result')
})
