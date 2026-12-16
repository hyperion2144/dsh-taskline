import test from 'node:test'
import assert from 'node:assert/strict'

// Fixture shim: 0.3.0 dropped the 0.2 task-event ops (Timeline derives the
// tree), but these tests describe task layouts as events. This tiny local fold
// builds the same tree shape from them; the production fold only knows the
// engine's own records now (ADR timeline §6.7).
const foldTaskEvents = (events) => {
  const tasks = new Map()
  const order = []
  for (const event of events) {
    if (event.op === 'create') {
      const status = event.task.status ?? 'active'
      const started = status === 'active' || status === 'paused' || status === 'blocked'
      tasks.set(event.task.id, { ...event.task, status, segments: started ? [{ start: event.task.start }] : [], foldedRanges: [], splitInto: [] })
      order.push(event.task.id)
    }
    if (event.op === 'patch' && event.changes?.status !== undefined) {
      const task = tasks.get(event.id)
      if (task === undefined) continue
      task.status = event.changes.status
      if (event.changes.start !== undefined) task.start = event.changes.start
      if (['active', 'paused', 'blocked'].includes(event.changes.status)) task.segments.push({ start: event.changes.start ?? task.start })
    }
    if (event.op === 'reopen') {
      const task = tasks.get(event.id)
      if (task === undefined) continue
      task.status = 'active'
      task.start = { atSeq: event.atSeq, anchorSeq: event.atSeq }
      task.segments.push({ start: task.start })
    }
    if (event.op === 'close') {
      const task = tasks.get(event.id)
      if (task === undefined) continue
      task.status = event.status
      task.end = event.end
      if (event.neverStarted !== true) task.segments = [{ start: task.start, end: event.end }]
    }
  }
  return { tasks, order, openRootId: null, folds: [], foldedSpans: [], replaced: null, recalls: [], nudges: [], defers: [], prunes: [], ccrs: [], requests: [], issues: [], error: null }
}
import { planUnits, protectedWindow, recommendUnits, unitIndex } from '../src/units/index.js'

const B = (anchorSeq) => ({ atSeq: 1, anchorSeq })

const EVENTS = {
  system: () => ({ type: 'system/message', data: {} }),
  user: () => ({ type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'hi' }] } }),
  assistant: () => ({ type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] } } }),
  result: () => ({ type: 'tool/result', data: { message: { role: 'tool', content: [{ type: 'text', text: 'x'.repeat(2000) }] } } }),
  checkpoint: () => ({ type: 'user/message', data: { role: 'user', source: { kind: 'compact-checkpoint' } }, sourceEventSeqs: [1] }),
}

/**
 * A session laid out as positions 0..n-1 with one event each; 300 tokens per position.
 * `zone` sets the recent zone: `{ messages, tokens }`. Both zero protects nothing;
 * the default keeps the last two messages, which is what the old count rule did.
 */
function fixture({ layout, tokens = 300, turnsPerPosition, openTurn = null, tree = foldTaskEvents([]), gapSplits = undefined, limits, config, isBalancedBefore = () => true, isBalancedAfter, events = {}, zone = { messages: 2, tokens: 0 } }) {
  const nodes = layout.map((_, index) => index + 1)
  const plan = planUnits({
    tree,
    nodes,
    tokensOf: () => tokens,
    eventOf: (seq) => events[seq] ?? EVENTS[layout[seq - 1]](),
    positionOf: (seq) => nodes.indexOf(seq),
    // The planner measures characters one way only (no token-times-four estimate), so a
    // fixture that exercises the ceiling has to hand in the measurer production uses.
    charsOf: (fromSeq, toSeq) => Math.max(1, nodes.indexOf(toSeq) - nodes.indexOf(fromSeq) + 1) * 1000,
    turns: turnsPerPosition ?? layout.map(() => 1),
    openTurn,
    toolNameAt: (position) => (layout[position] === 'result' ? 'read' : null),
    isBalancedBefore,
    ...(isBalancedAfter === undefined ? {} : { isBalancedAfter }),
    limits,
    config,
    ...(gapSplits === undefined ? {} : { gapSplits }),
    compress: { preserveRecentMessages: zone.messages, preserveRecentTokens: zone.tokens },
  })
  return { ...plan, nodes }
}

test('protected window: the recent zone the caller walked out, and nothing else', () => {
  // The open root task is no longer a protection level of its own (ADR 0017,
  // revised): a small one used to protect its whole span, which kept a long
  // open task's entire history on the surface.
  assert.deepEqual(protectedWindow({ length: 50, recentFrom: 40 }), { protectedFrom: 40, level: 'recent' })
  // No recent zone walked out: nothing before the end is protected.
  assert.deepEqual(protectedWindow({ length: 50, recentFrom: undefined }), { protectedFrom: 50, level: 'recent' })
  // A zone from the very first position protects everything.
  assert.deepEqual(protectedWindow({ length: 50, recentFrom: 0 }), { protectedFrom: 0, level: 'recent' })
})

test('an open turn with no node yet: every unit the plan offered still exists once its message lands', () => {
  // The step's pressure is checked before the turn's message is appended: the
  // turn is open with nothing on the surface in it.
  const closed = ['system', 'user', 'assistant', 'result', 'assistant', 'result', 'assistant', 'user', 'assistant', 'result', 'assistant', 'result']
  const zone = { messages: 3, tokens: 0 }
  const before = fixture({ layout: closed, turnsPerPosition: closed.map(() => 1), openTurn: 2, zone })
  // The same surface a moment later, with turn 2's message on it: the units the
  // first plan named are all still there (a nudge never recommends a unit that
  // has vanished by the time compress runs).
  const after = fixture({ layout: [...closed, 'user'], turnsPerPosition: [...closed.map(() => 1), 2], openTurn: 2, zone })
  const afterIds = new Set(after.units.map((unit) => unit.id))
  assert.ok(before.units.length > 0)
  assert.ok(before.units.every((unit) => afterIds.has(unit.id)), `lost: ${before.units.map((unit) => unit.id)} against ${[...afterIds]}`)
})

test('a closed task is one unit and the messages around it are gap units', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user']
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'work', start: B(3) } },
    { op: 'close', id: 't-1', atSeq: 4, status: 'done', end: B(4) },
  ])
  const { units, protectedFrom, level } = fixture({ layout, tree, zone: { messages: 2, tokens: 0 } })
  assert.equal(level, 'recent')
  assert.equal(protectedFrom, 8)
  assert.deepEqual(units.map((unit) => [unit.id, unit.kind, unit.fromSeq, unit.toSeq]), [
    // The session's first user message never folds (bili keeps the opening request visible).
    ['t-1', 'task', 3, 4],
    ['gap-5', 'gap', 5, 8],
  ])
})

test('an open root task protects only what the recent zone covers (no whole-task level)', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user']
  const tree = foldTaskEvents([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'open', start: B(5) } }])
  const { units, level, protectedFrom } = fixture({ layout, tree })
  // ADR 0017 revised: the open task is no longer a protection level of its own.
  assert.equal(level, 'recent')
  // The fixture's zone keeps the last 2 messages (positions 6 and 7), whatever
  // the open task that starts at position 4 holds.
  assert.equal(protectedFrom, 6)
  // The gap in front of the task folds, and the task's own head before the
  // window is offered as a foldable unit of its own (task-driven compaction §3):
  // folding it leaves the task open, its history replaced by a checkpoint of its own.
  assert.deepEqual(units.map((unit) => [unit.id, unit.toSeq]), [['gap-3', 4], ['t-1#5', 6]])
  assert.equal(units.find((unit) => unit.id === 't-1#5').head, true)
})

test('a closed task is one unit whatever its size: no ceiling splits or refuses it', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant']
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'big', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 9, status: 'done', end: B(5) },
  ])
  // ADR 0021 (2026-12-15): the unit is the task. There is no character ceiling
  // in the plan any more — the whole task is one foldable unit, and nothing is
  // left in an `oversized` bucket.
  const plan = fixture({ layout, tree, zone: { messages: 0, tokens: 0 }, config: {} })
  assert.deepEqual(plan.units.map((unit) => [unit.id, unit.taskId]), [['t-1', 't-1']])
  assert.equal(plan.oversized, undefined)
})


test('an open root with a closed child folds the child and never invents partial units', () => {
  const nodes = [1, 2, 3, 4, 5, 6, 7]
  const user = (seq) => ({ type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: `u${seq}` }] } })
  const assistant = (seq) => ({ type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: `a${seq}` }] } } })
  const events = { 1: { type: 'system/message', data: {} }, 2: user(2), 3: assistant(3), 4: user(4), 5: assistant(5), 6: assistant(6), 7: user(7) }
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'root', start: B(2) } },
    { op: 'create', task: { id: 't-1.1', parentTaskId: 't-1', title: 'child', start: B(4) } },
    { op: 'close', id: 't-1.1', atSeq: 6, status: 'done', end: B(6) },
  ])
  const plan = fixture({ layout: ['system', 'user', 'assistant', 'user', 'assistant', 'assistant', 'user'], tree, turnsPerPosition: [null, 1, 1, 1, 1, 1, 2], openTurn: 2, events, zone: { messages: 0, tokens: 0 } })
  const child = plan.units.filter((unit) => unit.taskId === 't-1.1')
  assert.deepEqual(child.map((unit) => [unit.fromSeq, unit.toSeq, unit.kind]), [[4, 6, 'task']])
  assert.equal(plan.units.filter((unit) => unit.kind === 'task-partial').length, 0)
})

test('a closed parent folds only its residual segments', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user']
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'parent', start: B(2) } },
    { op: 'create', task: { id: 't-1.1', parentTaskId: 't-1', title: 'child', start: B(4) } },
    { op: 'close', id: 't-1.1', atSeq: 4, status: 'done', end: B(5) },
    { op: 'close', id: 't-1', atSeq: 6, status: 'done', end: B(6) },
  ])
  const { units } = fixture({ layout, tree })
  assert.deepEqual(units.map((unit) => [unit.id, unit.kind, unit.fromSeq, unit.toSeq]), [
    ['t-1#3', 'task-segment', 3, 3],
    ['t-1.1', 'task', 4, 5],
    ['t-1#6', 'task-segment', 6, 6],
  ])
})

test('checkpoints split candidates and adjacent checkpoints become a distill group', () => {
  const layout = ['system', 'user', 'assistant', 'checkpoint', 'user', 'assistant', 'checkpoint', 'checkpoint', 'user', 'assistant']
  const { units, refoldGroups } = fixture({ layout, tokens: 1200 })
  assert.deepEqual(units.map((unit) => [unit.id, unit.fromSeq, unit.toSeq]), [
    ['gap-3', 3, 3],
    ['gap-5', 5, 6],
  ])
  // The three adjacent checkpoints are one group, tier-1 summaries only.
  assert.deepEqual(refoldGroups.map((group) => [group.id, group.fromSeq, group.toSeq]), [['fold-7', 7, 8]])
  assert.deepEqual(refoldGroups[0].tiers, [1])
  assert.deepEqual(refoldGroups[0].counts, { 1: 2 })
})

test('rows the harness regenerates never sit inside a unit: the span splits around them like around checkpoints', () => {
  const layout = ['system', 'user', 'injected', 'assistant', 'result', 'user', 'snapshot', 'assistant', 'user', 'assistant']
  const injected = (kind, form) => () => ({ type: 'user/message', data: { role: 'user', source: { kind, form }, content: [{ type: 'text', text: 'injected' }] } })
  const events = { 3: injected('agent-instructions')(), 7: injected('taskline', 'snapshot')() }
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'work', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 8, status: 'done', end: B(8) },
  ])
  // The task t-1 spans positions 1..7; the context row at 3 cuts it into pieces 2 and 4..8 — never 3. A plugin's
  // small per-step snapshot (7) is not worth a cut: it folds with its task.
  const { units } = fixture({ layout, tree, tokens: 1200, events })
  assert.deepEqual(units.map((unit) => [unit.id, unit.fromSeq, unit.toSeq]), [
    // The first user message (position 1) never folds, so the piece in front of the injected row is gone.
    ['t-1', 4, 8],
  ])
  // A taskline notice is content once read, like any other message: it folds with its task.
  const notice = { 3: injected('taskline', 'notice')(), 7: EVENTS.user }
  assert.deepEqual(fixture({ layout, tree, tokens: 1200, events: notice }).units.map((unit) => [unit.id, unit.fromSeq, unit.toSeq]), [['t-1', 3, 8]])
})

test('the request in front of the harness rows is a fragment, not the task: the rest keeps the task id', () => {
  const layout = ['system', 'user', 'injected', 'assistant', 'result', 'user', 'assistant']
  const injected = () => ({ type: 'user/message', data: { role: 'user', source: { kind: 'agent-instructions' }, content: [{ type: 'text', text: 'injected' }] } })
  const events = { 3: injected() }
  const nodes = layout.map((_, index) => index + 1)
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'work', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 7, status: 'done', end: B(7) },
  ])
  const plan = planUnits({
    tree,
    nodes,
    tokensOf: (seq) => (seq === 2 ? 120 : 3000),
    eventOf: (seq) => events[seq] ?? EVENTS[layout[seq - 1]](),
    positionOf: (seq) => nodes.indexOf(seq),
    turns: layout.map(() => 1),
    openTurn: null,
    toolNameAt: () => null,
    isBalancedBefore: () => true,
    compress: { preserveRecentMessages: 2, preserveRecentTokens: 0 },
  })
  // The 120-token request (position 1) is cut off by the injected row and dropped; the rest is the task, unsegmented.
  assert.deepEqual(plan.units.map((unit) => [unit.id, unit.fromSeq, unit.toSeq]), [['t-1', 4, 5]])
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

test('a closed task is a unit however small; only a gap needs the minimum size', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user']
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'work', start: B(3) } },
    { op: 'close', id: 't-1', atSeq: 4, status: 'done', end: B(4) },
  ])
  const { units } = fixture({ layout, tree, tokens: 10 })
  assert.deepEqual(units.map((unit) => [unit.id, unit.kind, unit.fromSeq, unit.toSeq]), [
    ['t-1', 'task', 3, 4],
  ])
})

test('a distill group runs through leftovers too small to fold, but stops at foldable content', () => {
  const plan = (tokensOf, compress) => planUnits({
    tree: foldTaskEvents([]),
    nodes: [1, 2, 3, 4, 5, 6],
    tokensOf,
    eventOf: (seq) => (seq === 1 ? { type: 'system/message', data: {} }
      : [2, 4, 5].includes(seq)
        ? { type: 'user/message', data: { role: 'user', source: { kind: 'compact-checkpoint' } }, sourceEventSeqs: [1] }
        : { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] } } }),
    positionOf: (seq) => seq - 1,
    turns: [null, 1, 1, 1, 1, 1],
    openTurn: 1,
    compress,
  })
  const groups = (result) => result.refoldGroups.map((group) => [group.fromSeq, group.toSeq])
  const zone = { preserveRecentMessages: 1, preserveRecentTokens: 0 }
  // A tiny leftover between checkpoints (the close result, the create call) folds with the run.
  assert.deepEqual(groups(plan((seq) => (seq === 3 ? 10 : 1200), zone)), [[2, 5]])
  // A leftover large enough to fold on its own stops the run; only the adjacent pair groups.
  assert.deepEqual(groups(plan((seq) => (seq === 3 ? 300 : 1200), zone)), [[4, 5]])
  // There is no per-group size floor any more: whether a group pays is the tier
  // thresholds' call (decide.js), so even two small summaries form a group.
  assert.deepEqual(groups(plan((seq) => (seq === 3 ? 10 : 500), zone)), [[2, 5]])
})

test('a taskline row between checkpoints neither ends the group nor becomes a gap unit', () => {
  const taskline = (seq) => ({ type: 'user/message', data: { role: 'user', source: { kind: 'taskline', form: 'notice' }, content: [{ type: 'text', text: 'nudge' }] } })
  const checkpoint = { type: 'user/message', data: { role: 'user', source: { kind: 'compact-checkpoint' } }, sourceEventSeqs: [1] }
  const plan = (tokensOf, eventOf) => planUnits({
    tree: foldTaskEvents([]),
    nodes: [1, 2, 3, 4, 5, 6],
    tokensOf,
    eventOf,
    positionOf: (seq) => seq - 1,
    turns: [null, 1, 1, 1, 1, 1],
    openTurn: 1,
    compress: { preserveRecentMessages: 1, preserveRecentTokens: 0 },
  })
  // A nudge that landed between two checkpoints: the run folds through it.
  const groups = (result) => result.refoldGroups.map((group) => [group.fromSeq, group.toSeq])
  assert.deepEqual(groups(plan((seq) => (seq === 3 ? 300 : 1200), (seq) => (seq === 1 ? { type: 'system/message', data: {} } : [2, 4, 5].includes(seq) ? checkpoint : seq === 3 ? taskline(seq) : { type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'hi' }] } }))), [[2, 5]])
  // The same row on its own is not a gap unit: nothing of the conversation is in it.
  const alone = plan((seq) => (seq === 3 ? 300 : 10), (seq) => (seq === 1 ? { type: 'system/message', data: {} } : seq === 3 ? taskline(seq) : seq === 4 ? { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] } } } : { type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'hi' }] } }))
  assert.deepEqual(alone.units, [])
  // A user message of the same size between the checkpoints still ends the run.
  assert.deepEqual(groups(plan((seq) => (seq === 3 ? 300 : 1200), (seq) => (seq === 1 ? { type: 'system/message', data: {} } : [2, 4, 5].includes(seq) ? checkpoint : { type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'hi' }] } }))), [[4, 5]])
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
    compress: { preserveRecentMessages: 1, preserveRecentTokens: 0 },
  })
  // Nothing of the task remains: no task unit is planned for it.
  assert.equal(plan.units.some((unit) => unit.taskId === 't-1'), false)
})

test('a planned task owns nothing: its span starts only when it is started', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user']
  const planned = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'planned', start: B(3), status: 'pending' } },
  ])
  const { units } = fixture({ layout, tree: planned })
  assert.ok(units.length > 0)
  assert.ok(units.every((unit) => unit.taskId === null), 'no unit belongs to the planned task')
  assert.ok(units.every((unit) => unit.kind === 'gap'))
  const started = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'started later', start: B(1), status: 'pending' } },
    { op: 'patch', id: 't-1', atSeq: 5, changes: { status: 'active', start: B(5) } },
    { op: 'close', id: 't-1', atSeq: 6, status: 'done', end: B(6) },
  ])
  const after = fixture({ layout, tree: started })
  assert.ok(after.units.some((unit) => unit.taskId === 't-1' && unit.fromSeq >= 5))
})

test('a task closed while never started is not a fold unit', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user']
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'working', start: B(2) } },
    { op: 'create', task: { id: 't-2', parentTaskId: null, title: 'never happens', start: B(3), status: 'pending' } },
    { op: 'close', id: 't-2', atSeq: 8, status: 'retired', end: B(3), neverStarted: true },
  ])
  const { units } = fixture({ layout, tree })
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
  const { units } = fixture({ layout, tree, zone: { messages: 6, tokens: 0 }, isBalancedBefore: balancedBefore })
  assert.ok(units.every((unit) => unit.fromSeq !== 4), 'the lone result is never a unit start')
})

test('a task split by checkpoints gets a unique id per piece', () => {
  const layout = ['system', 'user', 'assistant', 'checkpoint', 'user', 'assistant', 'checkpoint', 'user', 'assistant', 'user']
  const events = { 4: { seq: 4, type: 'user/message', data: { role: 'user', source: { kind: 'compact-checkpoint' }, content: [] } }, 7: { seq: 7, type: 'user/message', data: { role: 'user', source: { kind: 'compact-checkpoint' }, content: [] } } }
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'split', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 9, status: 'done', end: B(9) },
  ])
  const { units } = fixture({ layout, tree, zone: { messages: 1, tokens: 0 }, events })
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
  const { units } = fixture({ layout, tree, zone: { messages: 3, tokens: 0 } })
  const own = units.filter((unit) => unit.taskId === 't-1')
  assert.ok(own.length >= 1, 'the closed first segment is a unit of t-1')
  // The closed earlier segment is a task-segment unit; the OPEN task's head is
  // a unit too (kind 'task'), so the task can fold its history while staying open.
  const segment = own.find((unit) => unit.kind === 'task-segment')
  assert.ok(segment !== undefined && segment.id.startsWith('t-1#'))
  assert.ok(own.some((unit) => unit.head === true), 'the open segment offers its head')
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
  const { units } = fixture({ layout, tree, isBalancedAfter })
  const own = units.find((unit) => unit.taskId === 't-1')
  assert.ok(own !== undefined, 'the task is a unit')
  assert.equal(own.toSeq, 4, 'the unit ends on the result node')
  assert.ok(!units.some((unit) => unit.kind === 'gap' && unit.fromSeq === 4), 'no gap starts on the orphaned result')
})

test('the rest of a partly folded task is named after where it starts, so it never collides with the earlier record (#57)', () => {
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 9, status: 'done', end: B(9) },
  ])
  const run = (nodes, positionOf, events) => planUnits({
    tree, nodes, tokensOf: () => 300, eventOf: (seq) => events[seq], positionOf,
    turns: nodes.map(() => 1), openTurn: null, toolNameAt: () => null, isBalancedBefore: () => true,
    compress: { preserveRecentMessages: 0, preserveRecentTokens: 0 }, config: {},
  })
  // Before any fold: system, then the task's own nodes 2..9.
  const before = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  const plain = Object.fromEntries(before.map((seq) => [seq, seq === 1 ? EVENTS.system() : seq % 2 === 0 ? EVENTS.user() : EVENTS.assistant()]))
  assert.deepEqual(run(before, (seq) => before.indexOf(seq), plain).units.map((unit) => unit.id), ['t-1'])
  // The task's first half is a checkpoint now: node 6 stands for 2..5. The start
  // anchor relocates (end edge lands on the checkpoint, start edge right after it).
  const after = [1, 6, 7, 8, 9]
  const folded = { ...plain, 6: EVENTS.checkpoint() }
  const relocating = (seq, edge = 'end') => {
    if (seq >= 2 && seq <= 5) return edge === 'start' ? after.indexOf(6) + 1 : after.indexOf(6)
    return after.indexOf(seq)
  }
  const rest = run(after, relocating, folded)
  assert.deepEqual(rest.units.map((unit) => unit.id), ['t-1#7', 't-1#9'])
  // The plan says which positions are checkpoints, for the fold runs to stop at.
  assert.deepEqual(rest.checkpoints, [1])
  assert.deepEqual(run(before, (seq) => before.indexOf(seq), plain).checkpoints, [])
})

test('the plan names the head of the latest turn, which never folds by force', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'system', 'user', 'assistant', 'user', 'assistant']
  // One turn: its head is everything before the first reply.
  const one = fixture({ layout, turnsPerPosition: layout.map(() => 1) })
  assert.deepEqual([one.headGroupFrom, one.headGroupTo], [0, 1])
  // Two turns: the latest one's head, the system row in front of it included.
  const two = fixture({ layout, turnsPerPosition: [1, 1, 1, 1, 1, 2, 2, 2, 2, 2] })
  assert.deepEqual([two.headGroupFrom, two.headGroupTo], [5, 6])
  // A turn whose first node is not a system row still takes the one in front.
  const late = fixture({ layout, turnsPerPosition: [1, 1, 1, 1, 1, 1, 2, 2, 2, 2] })
  assert.deepEqual([late.headGroupFrom, late.headGroupTo], [5, 6])
  // Rows without a turn inside the latest turn's head (a checkpoint, an injected row) do not end it.
  const sparse = fixture({ layout: ['system', 'user', 'checkpoint', 'assistant', 'user', 'assistant'], turnsPerPosition: [undefined, 1, undefined, 1, 1, 1] })
  assert.deepEqual([sparse.headGroupFrom, sparse.headGroupTo], [0, 2])
  // An earlier turn behind such rows still bounds it.
  const earlier = fixture({ layout: ['system', 'user', 'assistant', 'checkpoint', 'user', 'assistant'], turnsPerPosition: [undefined, 1, 1, undefined, 2, 2] })
  assert.deepEqual([earlier.headGroupFrom, earlier.headGroupTo], [3, 4])
})

test('the recent zone keeps the last messages and, when tokens say so, reaches further back', () => {
  const layout = ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user']
  // Three messages kept, tokens ignored: the last three positions.
  const byCount = fixture({ layout, zone: { messages: 3, tokens: 0 } })
  assert.deepEqual([byCount.protectedFrom, byCount.level], [5, 'recent'])
  // Heavy tokens pull the zone back: 5000 tokens of 1000-token messages keep four.
  const byTokens = fixture({ layout, tokens: 1000, zone: { messages: 99, tokens: 5000 } })
  assert.deepEqual([byTokens.protectedFrom, byTokens.level], [3, 'recent'])
})

test('the first user message never folds, and a protected tool result is a barrier wherever it sits', () => {
  const layout = ['system', 'user', 'assistant', 'result', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant']
  const events = { 4: { type: 'tool/result', data: { message: { role: 'tool', content: [{ type: 'text', text: 'x'.repeat(2000) }] } } } }
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'work', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 9, status: 'done', end: B(9) },
  ])
  const plan = (compress) => planUnits({
    tree,
    nodes: layout.map((_, index) => index + 1),
    tokensOf: () => 300,
    eventOf: (seq) => events[seq] ?? EVENTS[layout[seq - 1]](),
    positionOf: (seq) => seq - 1,
    turns: layout.map(() => 1),
    openTurn: null,
    toolNameAt: (position) => (position === 3 ? 'grep' : null),
    isBalancedBefore: () => true,
    compress,
  })
  const none = { preserveRecentMessages: 0, preserveRecentTokens: 0 }
  // The first user message (seq 2) is cut out of the task unit.
  assert.deepEqual(plan(none).units.map((unit) => [unit.id, unit.fromSeq, unit.toSeq]), [
    // Single piece, so the id keeps the task's own: it starts where the barrier let it.
    ['t-1', 3, 9],
    ['gap-10', 10, 10],
  ])
  // A grep result never folds, wherever it sits: the span splits around it.
  assert.deepEqual(plan({ ...none, protectedTools: ['grep'] }).units.map((unit) => [unit.id, unit.fromSeq, unit.toSeq]), [
    ['t-1#3', 3, 3],
    ['t-1#5', 5, 9],
    ['gap-10', 10, 10],
  ])
})

test('a step of recommended units is taken from the newest one back, and comes back in surface order', () => {
  const unit = (id, fromPos, toPos, tokens) => ({ id, fromPos, toPos, tokens })
  const t1 = unit('t-1', 1, 9, 4000)
  const gap = unit('gap-12', 10, 12, 500)
  const t2 = unit('t-2', 13, 30, 90000)
  const t3 = unit('t-3', 31, 40, 20000)
  const plan = { units: [t1, gap, t2, t3], refoldGroups: [] }
  // One step of 100k: the newest two hold 110k, enough; the older two stay.
  assert.deepEqual(recommendUnits(plan, 100_000), { recommended: [t2, t3], rest: [t1, gap] })
  // The unit that crosses the step is taken whole.
  assert.deepEqual(recommendUnits(plan, 20_001).recommended, [t2, t3])
  // A step the newest unit covers: that one alone.
  assert.deepEqual(recommendUnits(plan, 20_000).recommended, [t3])
  // A step nothing reaches, or no step at all (an unknown window): every unit, oldest first.
  assert.deepEqual(recommendUnits(plan, 1_000_000).recommended, [t1, gap, t2, t3])
  assert.deepEqual(recommendUnits(plan, null), { recommended: [t1, gap, t2, t3], rest: [] })
  assert.deepEqual(recommendUnits({ units: [], refoldGroups: [] }, 1000), { recommended: [], rest: [] })
  // A re-fold group is in the pool with the units: newest first it joins the
  // step only while nothing foldable is newer than it.
  const group = unit('fold-1', 5, 8, 3000)
  const withGroup = { units: [t1, gap, t2, t3], refoldGroups: [group] }
  assert.deepEqual(recommendUnits(withGroup, 100_000), { recommended: [t2, t3], rest: [t1, group, gap] })
  assert.deepEqual(recommendUnits({ units: [t1, gap], refoldGroups: [group] }, 20_000), { recommended: [t1, group, gap], rest: [] })
  assert.deepEqual(recommendUnits({ units: [], refoldGroups: [group] }, 20_000).recommended, [group])
})

test('a unit answers to its id and to <id>#<fromSeq>: a name the nudge used before a fold still resolves', () => {
  const index = unitIndex({ units: [{ id: 't-1', fromSeq: 12, toSeq: 29 }, { id: 'gap-40', fromSeq: 40, toSeq: 44 }], refoldGroups: [{ id: 'fold-54', fromSeq: 54, toSeq: 60 }] })
  assert.equal(index.get('t-1').fromSeq, 12)
  assert.equal(index.get('t-1#12').id, 't-1')
  assert.equal(index.get('fold-54#54').id, 'fold-54')
  // A name from an earlier step: the seq no longer starts a unit (a unit is never
  // cut) and resolves to the task that holds it now.
  assert.equal(index.get('t-1#32').id, 't-1')
  // A real id never yields to an alias.
  const segmented = unitIndex({ units: [{ id: 't-1#12', fromSeq: 12, toSeq: 29 }, { id: 't-1#32', fromSeq: 32, toSeq: 37 }], refoldGroups: [] })
  assert.equal(segmented.get('t-1#32').toSeq, 37)
  assert.equal(segmented.get('t-1#12#12').id, 't-1#12')
})

test('a divided run of unattributed conversation yields one gap unit per part, still unattributed', () => {
  // Position 2 is the session's first user message (a barrier), so the run is 3..12.
  const layout = ['system', 'user', 'assistant', 'assistant', 'assistant', 'assistant', 'assistant', 'assistant', 'assistant', 'assistant', 'assistant', 'assistant']
  const gapSplits = [{
    gapFromSeq: 3,
    gapToSeq: 12,
    parts: [{ title: 'a', fromSeq: 3, toSeq: 6 }, { title: 'b', fromSeq: 7, toSeq: 12 }],
  }]
  const { units } = fixture({ layout, gapSplits, zone: { messages: 0, tokens: 0 } })
  const gaps = units.filter((unit) => unit.kind === 'gap')
  assert.deepEqual(gaps.map((unit) => [unit.fromSeq, unit.toSeq, unit.taskId]), [[3, 6, null], [7, 12, null]])
  assert.match(gaps[0].title, /第 1\/2 段/)
  assert.match(gaps[1].title, /第 2\/2 段/)
})

  test('a run over any historic ceiling is one gap unit: nothing is left unfoldable', () => {
    const layout = ['system', 'user', 'assistant', 'assistant']
    const config = {}
    const { units, oversized } = fixture({ layout, config, zone: { messages: 0, tokens: 0 } })
    // ADR 0021 (2026-12-15): the ceiling no longer gates folding — the whole run
    // is one gap unit, and there is no `oversized` bucket.
    assert.equal(units.length, 1)
    assert.equal(units[0].kind, 'gap')
    assert.equal(oversized, undefined)
  })
