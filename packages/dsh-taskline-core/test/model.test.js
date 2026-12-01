import test from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

import { TaskRuleError, foldTaskEvents, planGapSplit, planPatches, planSplit, requestTarget, validateEvent } from '../src/model/index.js'
import { resolveConfig } from '../src/settings/index.js'

const B = (anchorSeq) => ({ atSeq: 100, anchorSeq })
const options = (overrides = {}) => ({ atSeq: 100, maxDepth: 2, startBoundaryForRoot: () => B(1), startBoundaryForChild: () => B(2), endBoundary: () => B(50), ...overrides })

/** Plan patches against a log, append the planned events, and fold the result. */
function applyAll(log, patches, overrides) {
  const tree = foldTaskEvents(log)
  const events = planPatches(tree, patches, options(overrides))
  return [...log, ...events]
}

test('a second root task is refused while one is open', () => {
  const log = applyAll([], [{ title: 'a' }])
  assert.equal(foldTaskEvents(log).openRootId, 't-1')
  assert.throws(() => planPatches(foldTaskEvents(log), [{ title: 'b' }], options()), (error) => error instanceof TaskRuleError && error.code === 'root-open')
})

test('nothing closes a task except an explicit close', () => {
  const log = applyAll([], [{ title: 'a' }])
  const edited = foldTaskEvents(applyAll(log, [{ id: 't-1', done: [3, 3], note: 'all done' }]))
  assert.equal(edited.tasks.get('t-1').status, 'active')
  assert.deepEqual(edited.tasks.get('t-1').done, [3, 3])
  assert.equal(edited.tasks.get('t-1').note, 'all done')
})

test('closing is explicit, needs no open children, and never cascades', () => {
  const log = applyAll([], [{ title: 'parent' }])
  const withChild = applyAll(log, [{ title: 'child', parentTaskId: 't-1' }])
  assert.equal(foldTaskEvents(withChild).tasks.get('t-1.1').title, 'child')
  assert.throws(() => planPatches(foldTaskEvents(withChild), [{ id: 't-1', status: 'done' }], options()), /child t-1\.1 is still open/)
  const closed = foldTaskEvents(applyAll(withChild, [{ id: 't-1.1', status: 'done' }, { id: 't-1', status: 'retired' }]))
  assert.equal(closed.tasks.get('t-1.1').status, 'done')
  assert.equal(closed.tasks.get('t-1').status, 'retired')
  assert.equal(closed.openRootId, null)
})

test('retiring a parent never closes its children by itself', () => {
  const log = applyAll([], [{ title: 'parent' }])
  const withChild = applyAll(log, [{ title: 'child', parentTaskId: 't-1' }])
  assert.throws(() => planPatches(foldTaskEvents(withChild), [{ id: 't-1', status: 'retired' }], options()), /still open/)
})

test('a closed task reopens only through an explicit open status', () => {
  const log = applyAll([], [{ title: 'a', status: 'done' }])
  assert.equal(foldTaskEvents(log).tasks.get('t-1').status, 'done')
  const noted = foldTaskEvents(applyAll(log, [{ id: 't-1', note: 'still relevant' }]))
  assert.equal(noted.tasks.get('t-1').status, 'done')
  assert.equal(noted.tasks.get('t-1').note, 'still relevant')
  const reopened = foldTaskEvents(applyAll(log, [{ id: 't-1', status: 'active' }]))
  assert.equal(reopened.tasks.get('t-1').status, 'active')
  assert.equal(reopened.openRootId, 't-1')
})

test('nesting depth and disabled nesting are enforced', () => {
  const log = applyAll([], [{ title: 'a' }])
  assert.throws(() => planPatches(foldTaskEvents(log), [{ title: 'c', parentTaskId: 't-1' }], options({ maxDepth: 0 })), /nesting is disabled/)
  const child = applyAll(log, [{ title: 'c', parentTaskId: 't-1' }])
  const grandchild = applyAll(child, [{ title: 'g', parentTaskId: 't-1.1' }])
  assert.throws(() => planPatches(foldTaskEvents(grandchild), [{ title: 'x', parentTaskId: 't-1.1.1' }], options()), /exceeds nesting.maxDepth/)
})

test('the default nesting depth allows two levels of subtasks (ADR 0021: a split task needs room to split again)', () => {
  const { maxDepth } = resolveConfig(undefined).nesting
  assert.equal(maxDepth, 2)
  const log = applyAll([], [{ title: 'a' }])
  const child = applyAll(log, [{ title: 'c', parentTaskId: 't-1' }], { maxDepth })
  const grandchild = applyAll(child, [{ title: 'g', parentTaskId: 't-1.1' }], { maxDepth })
  assert.deepEqual(foldTaskEvents(grandchild).order, ['t-1', 't-1.1', 't-1.1.1'])
  assert.throws(() => planPatches(foldTaskEvents(grandchild), [{ title: 'x', parentTaskId: 't-1.1.1' }], options({ maxDepth })), /exceeds nesting.maxDepth=2/)
})

test('one batch sees its own earlier patches', () => {
  const log = applyAll([], [{ title: 'a' }, { id: 't-1', note: 'first' }])
  assert.equal(foldTaskEvents(log).tasks.get('t-1').note, 'first')
})

test('v0.1 records are ignored instead of crashing the fold', () => {
  const tree = foldTaskEvents([{ op: 'complete', id: 't-1', outcome: 'completed' }, { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'new', start: B(1) } }])
  assert.equal(tree.order.length, 1)
  assert.equal(tree.tasks.get('t-1').title, 'new')
})

test('fork marks open tasks as inherited', () => {
  const forked = foldTaskEvents([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'a', start: B(1) } }, { op: 'fork', inheritedOpenIds: ['t-1'] }])
  assert.equal(forked.tasks.get('t-1').inherited, true)
})

test('fold records attach to their task and derive none/partial/full', () => {
  const base = [
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'a', start: B(1) } },
    { op: 'close', id: 't-1', atSeq: 9, status: 'done', end: B(5) },
  ]
  const partial = foldTaskEvents([...base, { op: 'fold', atSeq: 10, by: 'engine', unit: { id: 't-1#3', kind: 'task-segment', taskId: 't-1', fromSeq: 3, toSeq: 4 } }])
  assert.equal(partial.tasks.get('t-1').foldState, 'partial')
  const full = foldTaskEvents([...base, { op: 'fold', atSeq: 10, by: 'model', unit: { id: 't-1', kind: 'task', taskId: 't-1', fromSeq: 1, toSeq: 5 } }])
  assert.equal(full.tasks.get('t-1').foldState, 'full')
  assert.equal(full.folds[0].taskId, 't-1')
})

test('fold state is read by surface position, not by seq interval', () => {
  const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })
  // A fold before the task replaced node 1 with checkpoint 3: on the surface 3
  // stands before the task, but its seq falls inside the task's numeric range.
  const before = { nodes: [3, 2, 4, 5, 6], history: [3, 1, 2, 4, 5, 6] }
  const events = [
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'a', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 9, status: 'done', end: B(5) },
  ]
  const folded = { op: 'fold', atSeq: 10, by: 'model', tokens: 9, afterTokens: 1, unit: { id: 'gap-1', kind: 'gap', fromSeq: 2, toSeq: 5 }, units: [{ id: 'gap-1', kind: 'gap', fromSeq: 2, toSeq: 2 }, { id: 't-1', kind: 'task', taskId: 't-1', fromSeq: 2, toSeq: 5 }], span: { fromSeq: 2, toSeq: 5 } }
  // The task's nodes are gone from the surface; the live checkpoint is not its content.
  const full = foldTaskEvents([...events, folded], { surface: { nodes: [3, 6], history: before.history } })
  assert.equal(full.tasks.get('t-1').foldState, 'full')
  // A neighbour's batch took the boundary node the two tasks share: the task is partial.
  const shared = [
    ...events,
    { op: 'create', task: { id: 't-2', parentTaskId: null, title: 'b', start: B(5) } },
    { op: 'close', id: 't-2', atSeq: 12, status: 'done', end: B(8) },
  ]
  const neighbour = { op: 'fold', atSeq: 13, by: 'model', tokens: 9, afterTokens: 1, unit: { id: 't-1', kind: 'task', taskId: 't-1', fromSeq: 2, toSeq: 5 } }
  const partial = foldTaskEvents([...shared, neighbour], { surface: { nodes: [3, 6, 7, 8], history: [3, 1, 2, 4, 5, 6, 7, 8] } })
  assert.equal(partial.tasks.get('t-1').foldState, 'full')
  assert.equal(partial.tasks.get('t-2').foldState, 'partial')
  // Nothing folded: none, whatever else is on the surface.
  assert.equal(foldTaskEvents(events, { surface: before }).tasks.get('t-1').foldState, 'none')
})

test('a fold record whose seqs are out of order is valid: its range is a surface position', () => {
  const outOfOrder = { op: 'fold', atSeq: 10, by: 'engine', tokens: 5, afterTokens: 1, unit: { id: 't-1#9', kind: 'task-segment', fromSeq: 9, toSeq: 3 }, span: { fromSeq: 9, toSeq: 3 } }
  const tree = foldTaskEvents([outOfOrder])
  assert.deepEqual(tree.issues, [])
  assert.deepEqual(tree.folds[0].span, { fromSeq: 9, toSeq: 3 })
  // An end that is not a number is still rejected, and a span without one is dropped.
  const broken = foldTaskEvents([{ ...outOfOrder, unit: { ...outOfOrder.unit, toSeq: 'nope' }, span: { fromSeq: 9, toSeq: undefined } }])
  assert.match(broken.issues[0].message, /finite/)
  assert.equal(broken.folds.length, 0)
})

test('v0.1 records translate to their v0.2 meaning: complete closes, rename patches, reopen reopens, compaction is dropped', () => {
  const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'old one', start: B(2) } },
    { op: 'rename', id: 't-1', title: 'renamed one' },
    { op: 'complete', id: 't-1', outcome: 'completed', end: B(9) },
    { op: 'compact', backend: 'bili', outcome: 'ok' },
    { op: 'create', task: { id: 't-2', parentTaskId: null, title: 'old two', start: B(12) } },
    { op: 'complete', id: 't-2', outcome: 'abandoned', end: B(20) },
    { op: 'reopen', id: 't-2' },
  ])
  assert.deepEqual(tree.issues, [])
  assert.deepEqual(tree.order, ['t-1', 't-2'])
  assert.equal(tree.tasks.get('t-1').title, 'renamed one')
  assert.equal(tree.tasks.get('t-1').status, 'done')
  assert.equal(tree.tasks.get('t-2').status, 'active')
  assert.equal(tree.openRootId, 't-2')
})

test('a record the rules reject is skipped and surfaced, never fatal to the tree', () => {
  const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'first', start: B(2) } },
    { op: 'create', task: { id: 't-2', parentTaskId: null, title: 'second', start: B(5) } },
    { op: 'patch', id: 't-1', atSeq: 6, changes: { title: 'still here' } },
    { op: 'close', id: 't-9', atSeq: 7, status: 'done', end: B(7) },
  ])
  assert.deepEqual(tree.order, ['t-1'])
  assert.equal(tree.tasks.get('t-1').title, 'still here')
  assert.equal(tree.issues.length, 2)
  assert.match(tree.issues[0].message, /still started/)
  assert.match(tree.issues[1].message, /unknown task/)
  assert.equal(tree.error, tree.issues[1].message)
})

test('planning: a pending root can be created while another root is started; starting it needs the slot and stamps the real start', () => {
  const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })
  const boundaries = {
    atSeq: 10,
    maxDepth: 1,
    startBoundaryForRoot: () => B(10),
    startBoundaryForChild: () => B(10),
    endBoundary: () => B(10),
  }
  const started = foldTaskEvents([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'working', start: B(2) } }])
  // Planning alongside a started root is allowed; the create carries status pending.
  const planned = planPatches(started, [{ title: 'next', status: 'pending' }], boundaries)
  assert.equal(planned.length, 1)
  assert.equal(planned[0].op, 'create')
  assert.equal(planned[0].task.status, 'pending')
  const withPlanned = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'working', start: B(2) } },
    { op: 'create', task: { id: 't-2', parentTaskId: null, title: 'next', start: B(10), status: 'pending' } },
  ])
  assert.equal(withPlanned.openRootId, 't-1')
  // A started root without pending on it is still exclusive.
  assert.throws(() => planPatches(withPlanned, [{ title: 'third' }], boundaries), /still started/)
  // Starting the planned root while t-1 is started is refused; after the close it stamps the start.
  assert.throws(() => planPatches(withPlanned, [{ id: 't-2', status: 'active' }], boundaries), /still started/)
  const closedTree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'working', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 9, status: 'done', end: B(9) },
    { op: 'create', task: { id: 't-2', parentTaskId: null, title: 'next', start: B(10), status: 'pending' } },
  ])
  assert.equal(closedTree.openRootId, null)
  const startEvents = planPatches(closedTree, [{ id: 't-2', status: 'active' }], { ...boundaries, startBoundaryForRoot: () => B(20) })
  assert.deepEqual(startEvents, [{ op: 'patch', id: 't-2', atSeq: 10, changes: { status: 'active', start: B(20) } }])
  const startedTree = foldTaskEvents([
    { op: 'create', task: { id: 't-2', parentTaskId: null, title: 'next', start: B(10), status: 'pending' } },
    ...startEvents,
  ])
  assert.equal(startedTree.openRootId, 't-2')
  assert.equal(startedTree.tasks.get('t-2').start.anchorSeq, 20)
  // Un-starting releases the slot again.
  const unstarted = foldTaskEvents([...startEvents, { op: 'patch', id: 't-2', atSeq: 30, changes: { status: 'pending' } }])
  assert.equal(unstarted.openRootId, null)
})

test('planning: several pending roots and a planned child can be created in one batch', () => {
  const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })
  const boundaries = { atSeq: 1, maxDepth: 1, startBoundaryForRoot: () => B(1), startBoundaryForChild: () => B(1), endBoundary: () => B(1) }
  const events = planPatches(foldTaskEvents([]), [
    { title: 'one', status: 'pending' },
    { title: 'two', status: 'pending' },
    { parentTaskId: 't-1', title: 'step', status: 'pending' },
  ], boundaries)
  assert.deepEqual(events.filter((event) => event.op === 'create').map((event) => `${event.task.id}:${event.task.status}`), ['t-1:pending', 't-2:pending', 't-1.1:pending'])
  const tree = foldTaskEvents(events)
  assert.equal(tree.openRootId, null)
  assert.equal(tree.tasks.get('t-1.1').parentTaskId, 't-1')
})

test('a started child needs a started parent: one started branch at a time, on create, start and reopen', () => {
  const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })
  const boundaries = { atSeq: 10, maxDepth: 2, startBoundaryForRoot: () => B(10), startBoundaryForChild: () => B(10), endBoundary: () => B(10) }
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'started root', start: B(2) } },
    { op: 'create', task: { id: 't-2', parentTaskId: null, title: 'planned root', start: B(4), status: 'pending' } },
    { op: 'create', task: { id: 't-2.1', parentTaskId: 't-2', title: 'planned child', start: B(4), status: 'pending' } },
  ])
  // Starting the planned child while its parent is only planned is refused.
  assert.throws(() => planPatches(tree, [{ id: 't-2.1', status: 'active' }], boundaries), /parent is not started/)
  // Creating a started child under a planned parent is refused; planning one is fine.
  assert.throws(() => planPatches(tree, [{ parentTaskId: 't-2', title: 'eager' }], boundaries), /parent task t-2 is pending/)
  const planned = planPatches(tree, [{ parentTaskId: 't-2', title: 'calm', status: 'pending' }], boundaries)
  assert.equal(planned[0].task.status, 'pending')
  // The fold agrees with the rules on replay.
  assert.match(foldTaskEvents([
    { op: 'create', task: { id: 't-2', parentTaskId: null, title: 'planned root', start: B(4), status: 'pending' } },
    { op: 'create', task: { id: 't-2.1', parentTaskId: 't-2', title: 'eager', start: B(4) } },
  ]).issues[0].message, /parent task is not started/)
  // Reopening a closed child needs a started parent.
  const closedChild = foldTaskEvents([
    { op: 'create', task: { id: 't-2', parentTaskId: null, title: 'planned root', start: B(4), status: 'pending' } },
    { op: 'create', task: { id: 't-2.1', parentTaskId: 't-2', title: 'child', start: B(4), status: 'pending' } },
    { op: 'close', id: 't-2.1', atSeq: 5, status: 'done', end: B(4), neverStarted: true },
  ])
  assert.throws(() => planPatches(closedChild, [{ id: 't-2.1', status: 'active' }], boundaries), /parent is not started/)
  // Starting the parent first makes the child startable.
  const parentStarted = planPatches(closedChild, [{ id: 't-2', status: 'active' }, { id: 't-2.1', status: 'active' }], boundaries)
  assert.deepEqual(parentStarted.map((event) => event.op), ['patch', 'reopen', 'patch'])
})

test('closing a task that never started leaves no span', () => {
  const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })
  const boundaries = { atSeq: 20, maxDepth: 1, startBoundaryForRoot: () => B(20), startBoundaryForChild: () => B(20), endBoundary: () => B(30) }
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'working', start: B(2) } },
    { op: 'create', task: { id: 't-2', parentTaskId: null, title: 'never happens', start: B(20), status: 'pending' } },
  ])
  const [close] = planPatches(tree, [{ id: 't-2', status: 'retired' }], boundaries)
  assert.equal(close.neverStarted, true)
  assert.deepEqual(close.end, tree.tasks.get('t-2').start)
  const closed = foldTaskEvents([
    { op: 'create', task: { id: 't-2', parentTaskId: null, title: 'never happens', start: B(20), status: 'pending' } },
    close,
  ])
  assert.equal(closed.tasks.get('t-2').neverStarted, true)
  assert.equal(closed.tasks.get('t-2').endSeq ?? closed.tasks.get('t-2').end.anchorSeq, 20)
  // A started task that closes normally is not marked.
  const started = foldTaskEvents([{ op: 'create', task: { id: 't-3', parentTaskId: null, title: 'real', start: B(2) } }])
  const [normal] = planPatches(started, [{ id: 't-3', status: 'done' }], boundaries)
  assert.equal(normal.neverStarted, undefined)
})

test('reopening a task moves its start to the reopen, so it owns only later work', () => {
  const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })
  const boundaries = { atSeq: 50, maxDepth: 1, startBoundaryForRoot: () => B(50), startBoundaryForChild: () => B(50), endBoundary: () => B(50) }
  const closed = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'old', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 9, status: 'done', end: B(9) },
  ])
  const events = planPatches(closed, [{ id: 't-1', status: 'active' }], boundaries)
  assert.deepEqual(events.map((event) => event.op), ['reopen', 'patch'])
  assert.deepEqual(events[1].changes, { status: 'active', start: B(50) })
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'old', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 9, status: 'done', end: B(9) },
    ...events,
  ])
  assert.equal(tree.tasks.get('t-1').start.anchorSeq, 50)
  assert.equal(tree.openRootId, 't-1')
})

test('a task keeps every segment it owned: reopen opens a new one, close ends it', () => {
  const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'old', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 9, status: 'done', end: B(9) },
    { op: 'reopen', id: 't-1', atSeq: 20 },
    { op: 'patch', id: 't-1', atSeq: 20, changes: { status: 'active', start: B(22) } },
    { op: 'close', id: 't-1', atSeq: 30, status: 'done', end: B(30) },
    { op: 'reopen', id: 't-1', atSeq: 40 },
  ])
  const task = tree.tasks.get('t-1')
  assert.deepEqual(task.segments.map((segment) => [segment.start.anchorSeq, segment.end?.anchorSeq ?? null]), [[2, 9], [22, 30], [40, null]])
  assert.equal(task.start.anchorSeq, 40)
  assert.equal(task.end, undefined)
  // A legacy reopen without a start change starts at the reopen record itself.
  const legacy = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'old', start: B(2) } },
    { op: 'close', id: 't-1', atSeq: 9, status: 'done', end: B(9) },
    { op: 'reopen', id: 't-1', atSeq: 12 },
  ])
  assert.deepEqual(legacy.tasks.get('t-1').segments.map((segment) => [segment.start.anchorSeq, segment.end?.anchorSeq ?? null]), [[2, 9], [12, null]])
})

test('a root created or started after a close in the same batch starts after that close (#50)', () => {
  const B = (anchorSeq) => ({ atSeq: 100, anchorSeq })
  const tree = foldTaskEvents([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'a', start: B(2) } }])
  const asked = []
  const ends = []
  const options = {
    atSeq: 100,
    maxDepth: 2,
    startBoundaryForRoot: (after) => { asked.push(after); return B(20 + asked.length) },
    startBoundaryForChild: () => B(30),
    endBoundary: () => { const end = B(10); ends.push(end); return end },
  }
  // close A, then create B in one call: B's start is asked for with A's end as its floor.
  const events = planPatches(tree, [{ id: 't-1', status: 'done' }, { title: 'b' }], options)
  assert.deepEqual(events.map((event) => event.op), ['close', 'create'])
  assert.deepEqual(asked, [ends[0]])
  assert.equal(events.at(-1).task.start.anchorSeq, 21)
  // The same for starting a planned root after a close.
  asked.length = 0
  const planned = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'a', start: B(2) } },
    { op: 'create', task: { id: 't-2', parentTaskId: null, title: 'b', start: B(3), status: 'pending' } },
  ])
  planPatches(planned, [{ id: 't-1', status: 'done' }, { id: 't-2', status: 'active' }], options)
  assert.deepEqual(asked, [ends.at(-1)])
})

test('a pause or continue the sidebar asked for waits until the task\x27s status moves: reached, missed, or replaced by a newer one', () => {
  const created = { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(1) } }
  const pause = { op: 'request', id: 't-1', action: 'pause', text: 'pause it', atSeq: 5, at: 1000, source: 'sidebar' }
  // Recorded and waiting; the delivery is not known yet.
  let tree = foldTaskEvents([created, pause])
  assert.deepEqual(tree.requests, [{ id: 't-1', action: 'pause', text: 'pause it', atSeq: 5, at: 1000, delivery: 'pending', outcome: 'pending' }])
  tree = foldTaskEvents([created, pause, { op: 'request-delivery', requestAt: 5, delivery: 'accepted' }])
  assert.equal(tree.requests[0].delivery, 'accepted')
  // A patch that does not move the status leaves it waiting.
  tree = foldTaskEvents([created, pause, { op: 'patch', id: 't-1', atSeq: 6, changes: { note: 'still working' } }])
  assert.equal(tree.requests[0].outcome, 'pending')
  // The status the request asked for applies it.
  tree = foldTaskEvents([created, pause, { op: 'patch', id: 't-1', atSeq: 7, changes: { status: 'paused' } }])
  assert.equal(tree.requests[0].outcome, 'applied')
  // A continue is missed when the task closes instead, and a newer request replaces one still waiting.
  const resume = { op: 'request', id: 't-1', action: 'resume', text: 'go on', atSeq: 8, at: 2000, source: 'sidebar' }
  const again = { ...resume, atSeq: 9, at: 2100 }
  tree = foldTaskEvents([created, pause, { op: 'patch', id: 't-1', atSeq: 7, changes: { status: 'paused' } }, resume, again, { op: 'close', id: 't-1', atSeq: 10, status: 'done', end: B(10) }])
  assert.deepEqual(tree.requests.map((request) => [request.action, request.atSeq, request.outcome]), [['pause', 5, 'applied'], ['resume', 8, 'superseded'], ['resume', 9, 'missed']])
  // A request for an unknown task or with an unknown action is rejected like any other
  // broken record: skipped, and surfaced as an issue.
  assert.equal(foldTaskEvents([{ op: 'request', id: 't-9', action: 'pause', text: 'x', atSeq: 5 }]).issues.length, 1)
  const broken = foldTaskEvents([created, { ...pause, action: 'finish' }])
  assert.equal(broken.issues.length, 1)
  assert.equal(broken.requests.length, 0)
})

test('every sidebar status button settles on the status it asks for', () => {
  assert.deepEqual(['start', 'done', 'pause', 'resume', 'blocked', 'retire', 'reopen'].map((action) => [action, requestTarget(action)]), [
    ['start', 'active'], ['done', 'done'], ['pause', 'paused'], ['resume', 'active'], ['blocked', 'blocked'], ['retire', 'retired'], ['reopen', 'active'],
  ])
  // A retire the model carries out settles the request; the task ends retired.
  const created = { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(1) } }
  const retire = { op: 'request', id: 't-1', action: 'retire', text: 'stop', atSeq: 5, source: 'sidebar' }
  const tree = foldTaskEvents([created, retire, { op: 'close', id: 't-1', atSeq: 6, status: 'retired', end: B(6) }])
  assert.deepEqual([tree.tasks.get('t-1').status, tree.requests[0].outcome], ['retired', 'applied'])
})
test('one level runs one started task: a sibling must be closed or retired, not merely paused', () => {
  const rootCreate = { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'root', start: B(1) } }
  const tree = foldTaskEvents([rootCreate])
  const at = (seq) => ({ atSeq: seq, startBoundaryForChild: () => B(2), endBoundary: () => B(50) })
  const createChild = (title) => ({ title, parentTaskId: 't-1' })
  // First child starts.
  const first = planPatches(tree, [createChild('one')], { atSeq: 5, maxDepth: 2, ...at(5) })
  assert.equal(first[0].task.id, 't-1.1')
  let live = foldTaskEvents([rootCreate, first[0]])
  // A second started child is refused while the first is started.
  assert.throws(
    () => planPatches(live, [createChild('two')], { atSeq: 9, maxDepth: 2, ...at(9) }),
    /t-1\.1 is still active; this level runs one task at a time/,
  )
  // Pausing it does not free the level: the user asked for one at a time.
  live = foldTaskEvents([rootCreate, first[0], { op: 'patch', id: 't-1.1', atSeq: 7, changes: { status: 'paused' } }])
  assert.throws(
    () => planPatches(live, [createChild('three')], { atSeq: 11, maxDepth: 2, ...at(11) }),
    /t-1\.1 is still paused; this level runs one task at a time/,
  )
})

test('a gap-split divides a run in order; the parts must cover it and stay at least two', () => {
  const split = { op: 'gap-split', atSeq: 100, gapFromSeq: 2, gapToSeq: 5, parts: [{ title: 'a', fromSeq: 2, toSeq: 3 }, { title: 'b', fromSeq: 4, toSeq: 5 }] }
  const tree = foldTaskEvents([split])
  assert.equal(tree.gapSplits.length, 1)
  assert.deepEqual(tree.gapSplits[0].parts.map((part) => [part.fromSeq, part.toSeq]), [[2, 3], [4, 5]])
  assert.throws(() => validateEvent({ ...split, parts: [{ title: 'a', fromSeq: 2, toSeq: 5 }] }), /at least two parts/)
  // Surface seqs are not consecutive: a later part may start past the previous
  // part's end, but it may not start inside it. 5 is a legal start after 3.
  assert.throws(() => validateEvent({ ...split, parts: [{ title: 'a', fromSeq: 2, toSeq: 3 }, { title: 'b', fromSeq: 3, toSeq: 5 }] }), /contiguous/)
  assert.equal(validateEvent(split), undefined)
  assert.throws(() => validateEvent({ ...split, parts: [{ title: 'a', fromSeq: 2, toSeq: 3 }, { title: 'b', fromSeq: 4, toSeq: 4 }] }), /must end at the gap end/)
})

// A defer answers a nudge without folding: the engine's compress({ defer }) writes
// it, and until it was in the vocabulary core refused the write (the record
// never landed, so a defer could not count as handled).
test('a nudge-defer record validates and lands on the tree as a defer', () => {
  assert.equal(validateEvent({ op: 'nudge-defer', atSeq: 4, reason: 'waiting for the fold' }), undefined)
  assert.throws(() => validateEvent({ op: 'nudge-defer', reason: 'x' }), /nudge-defer\.atSeq is required/)
  assert.throws(() => validateEvent({ op: 'nudge-defer', atSeq: 4 }), /nudge-defer\.reason is required/)
  const tree = foldTaskEvents([
    { op: 'nudge', atSeq: 3, pressure: 0.7, totalTokens: 70_000 },
    { op: 'nudge-defer', atSeq: 4, reason: 'waiting for the fold' },
  ])
  assert.deepEqual(tree.defers, [{ atSeq: 4, reason: 'waiting for the fold' }])
  assert.equal(tree.nudges.length, 1)
})

// The op vocabulary lives in three lists that nothing but discipline kept equal:
// the `OPS` set validateEvent admits, the cases validateEvent checks, and the
// cases the tree's apply folds. `nudge-defer` was added to the engine and to
// neither of the other two, so the write was refused. This reads the three
// lists off the source and holds them together.
test('the op vocabulary is one list: admitted, validated and folded alike', () => {
  const read = (relative) => readFileSync(new URL(relative, import.meta.url), 'utf8')
  const events = read('../src/model/events.js')
  const fold = read('../src/model/fold.js')
  const opsLiteral = /const OPS = new Set\(\[([^\]]*)\]\)/.exec(events)
  assert.ok(opsLiteral, 'OPS is still a literal Set in events.js')
  const admitted = new Set([...opsLiteral[1].matchAll(/'([^']+)'/g)].map((match) => match[1]))
  // validateEvent is the first top-level function after its doc comment; the
  // slice ends at the next top-level `export`, or the legacy translator's own
  // switch (complete / rename) would be read as validators.
  const validateStart = events.indexOf('export function validateEvent')
  const validateBody = events.slice(validateStart, events.indexOf('\nexport ', validateStart + 1))
  const validated = new Set([...validateBody.matchAll(/^\s{4}case '([a-z-]+)':/gm)].map((match) => match[1]))
  const applyBody = fold.slice(fold.indexOf('const apply = (event) => {'))
  const folded = new Set([...applyBody.slice(0, applyBody.indexOf('\n  }\n')).matchAll(/^\s{6}case '([a-z-]+)':/gm)].map((match) => match[1]))
  assert.deepEqual([...admitted].sort(), [...validated].sort(), 'every admitted op is validated and vice versa')
  assert.deepEqual([...admitted].sort(), [...folded].sort(), 'every admitted op has a case in the tree fold')
  assert.ok(admitted.size >= 15, `the vocabulary is intact (${admitted.size} ops)`)
})

test('a task created over an existing range is a claim: closed from birth, one closed segment', () => {
  const tree = foldTaskEvents([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'backfill', start: B(2), end: B(5), status: 'done' } }])
  const task = tree.tasks.get('t-1')
  assert.equal(task.status, 'done')
  assert.equal(task.end.anchorSeq, 5)
  assert.deepEqual(task.segments.map((segment) => [segment.start.anchorSeq, segment.end.anchorSeq]), [[2, 5]])
  assert.equal(tree.openRootId, null)
  // A claim must be closed: an open status with an end is refused.
  assert.throws(() => validateEvent({ op: 'create', task: { id: 't-2', parentTaskId: null, title: 'x', start: B(2), end: B(5), status: 'active' } }), /must be closed/)
})

test('planPatches claims a range as a closed root task and enforces the unit ceiling', () => {
  const planned = planPatches(foldTaskEvents([]), [{ title: 'backfill', fromSeq: 12, toSeq: 30 }], options())
  assert.equal(planned.length, 1)
  assert.equal(planned[0].op, 'create')
  assert.equal(planned[0].task.status, 'done')
  assert.deepEqual([planned[0].task.start.anchorSeq, planned[0].task.end.anchorSeq], [12, 30])
  // The ceiling no longer gates a claim (task-driven compaction): any range folds.
  assert.doesNotThrow(() => planPatches(foldTaskEvents([]), [{ title: 'big', fromSeq: 1, toSeq: 9 }], options({ unitCharsOf: () => 5000 })))
  assert.throws(
    () => planPatches(foldTaskEvents([]), [{ title: 'x', fromSeq: 1, toSeq: 9, status: 'active' }], options()),
    (error) => error instanceof TaskRuleError && error.code === 'claim-status',
  )
  assert.throws(
    () => planPatches(foldTaskEvents([]), [{ title: 'x', fromSeq: 9, toSeq: 1 }], options()),
    (error) => error instanceof TaskRuleError && error.code === 'claim-span',
  )
})

test('closing checks nothing about size: a huge open task closes and folds as one unit', () => {
  const log = applyAll([], [{ title: 'big' }])
  // ADR 0021 (2026-12-15): the unit is the task. No size check at close — even a
  // wiring that reports a huge span closes the task and lets the plan fold it.
  const over = options({
    endBoundary: () => B(50),

    unitCharsOf: () => 126_000,
    ownCharsOf: () => 126_000,
  })
  const closed = foldTaskEvents([...log, ...planPatches(foldTaskEvents(log), [{ id: 't-1', status: 'done' }], over)])
  assert.equal(closed.tasks.get('t-1').status, 'done')
})
test('a claim with toSeq creates a born-closed task over the range', () => {
  const planned = planPatches(foldTaskEvents([]), [{ title: 'claimed', fromSeq: 12, toSeq: 30 }], options())
  assert.equal(planned[0].op, 'create')
  assert.equal(planned[0].task.status, 'done')
  assert.deepEqual([planned[0].task.start.anchorSeq, planned[0].task.end.anchorSeq], [12, 30])
})

test('a claim without toSeq creates a live task that takes the started slot (task-driven compaction §2.4)', () => {
  const planned = planPatches(foldTaskEvents([]), [{ title: 'old work', fromSeq: 12 }], options())
  assert.equal(planned.length, 1)
  assert.equal(planned[0].op, 'create')
  // The event omits status: the record contract only allows `pending` on create,
  // and omission replays as an active, started task.
  assert.equal(planned[0].task.status, undefined)
  assert.equal(planned[0].task.end, undefined)
  const tree = foldTaskEvents(planned)
  assert.equal(tree.tasks.get('t-1').status, 'active')
  assert.equal(tree.openRootId, 't-1')
  // A live claim takes the single started-root slot: another start is refused.
  assert.throws(
    () => planPatches(tree, [{ title: 'another', status: 'active' }], options()),
    (error) => error instanceof TaskRuleError && error.code === 'root-open',
  )
  // A claim with toSeq stays born-closed: an explicit active on it is refused.
  assert.throws(
    () => planPatches(foldTaskEvents([]), [{ title: 'x', fromSeq: 1, toSeq: 9, status: 'active' }], options()),
    (error) => error instanceof TaskRuleError && error.code === 'claim-status',
  )
})
test('a split takes each part’s ending seq; the openings come from the surface walk (review #89)', () => {
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'big', start: B(10) } },
    { op: 'close', id: 't-1', atSeq: 40, status: 'done', end: B(40) },
  ])
  // Surface nodes need not be adjacent: 10 -> 21 (records in between) -> 40.
  // The surface is [10, 21, 40]: positions 0, 1, 2. Sequences are identities, so the
  // planner reads every boundary through the position map and writes it back.
  const nodes = [10, 21, 40]
  const nextSurfaceSeq = (seq) => (seq === 10 ? 21 : seq === 21 ? 40 : undefined)
  const event = planSplit(tree, 't-1', [
    { title: 'first', toSeq: 21 },
    { title: 'second', toSeq: 40 },
  ], { atSeq: 41, toPosition: (seq) => nodes.indexOf(seq), seqAt: (position) => nodes[position], charsOf: () => 100 })
  // A part opens at the first surface message after the previous part ends:
  // 21 is the first part's end, so the second opens at 40.
  assert.deepEqual(event.parts.map((part) => [part.title, part.fromSeq, part.toSeq]), [
      ['first', 10, 21],
      ['second', 40, 40],
    ])
  // The last part still has to end at the task end.
  assert.throws(() => planSplit(tree, 't-1', [
    { title: 'first', toSeq: 21 },
  ], { atSeq: 41, nextSurfaceSeq, charsOf: () => 100 }), (error) => error.code === 'split-parts')
  // A part boundary through a tool call and its result is refused: the fold
  // transaction would not be able to replace the span (review #89's failure).
  const balanced = { atSeq: 41, toPosition: (seq) => nodes.indexOf(seq), seqAt: (position) => nodes[position], charsOf: () => 100 }
  assert.throws(() => planSplit(tree, 't-1', [
    { title: 'first', toSeq: 21 },
    { title: 'second', toSeq: 40 },
  ], { ...balanced, isBalancedAfter: (seq) => seq !== 21 }), (error) => error.code === 'split-span' && /middle of a tool call/.test(error.message))
  assert.throws(() => planSplit(tree, 't-1', [
    { title: 'first', toSeq: 21 },
    { title: 'second', toSeq: 40 },
  ], { ...balanced, isBalancedBefore: (seq) => seq !== 40 }), (error) => error.code === 'split-span')
  // The parent's own opening is where the task was created — on the message that
  // carries the creating call — so it is not a balanced point, and the first
  // part must not be refused for it (real session: every split failed on this).
  const opened = planSplit(tree, 't-1', [
    { title: 'first', toSeq: 21 },
    { title: 'second', toSeq: 40 },
  ], { ...balanced, isBalancedBefore: (seq) => seq !== 10 })
  assert.deepEqual(opened.parts.map((part) => [part.fromSeq, part.toSeq]), [[10, 21], [40, 40]])
})

test('a split tiles what the parent owns: a part never spans a sub-task (review #99)', () => {
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'parent', start: B(10) } },
    { op: 'create', task: { id: 't-1.1', parentTaskId: 't-1', title: 'child', start: B(20) } },
    { op: 'close', id: 't-1.1', atSeq: 31, status: 'done', end: B(30) },
    { op: 'close', id: 't-1', atSeq: 41, status: 'done', end: B(40) },
  ])
  const nextSurfaceSeq = (seq) => seq + 1
  // The parent owns 10–19 and 31–40 (the child owns 20–30): the parts tile those
  // runs, and the second part opens right after the sub-task.
  const event = planSplit(tree, 't-1', [
    { title: 'before the child', toSeq: 19 },
    { title: 'after the child', toSeq: 40 },
  ], { atSeq: 42, nextSurfaceSeq, charsOf: () => 100 })
  assert.deepEqual(event.parts.map((part) => [part.fromSeq, part.toSeq]), [[10, 19], [31, 40]])
  // A part that would swallow the sub-task is refused with its name.
  // A part that would swallow the sub-task is refused with its name.
  assert.throws(() => planSplit(tree, 't-1', [
    { title: 'first', toSeq: 15 },
    { title: 'all of it', toSeq: 40 },
  ], { atSeq: 42, nextSurfaceSeq, charsOf: () => 100 }), (error) => error.code === 'split-overlap' && /t-1\.1/.test(error.message))
  // A parent whose sub-tasks cover its whole span has nothing of its own to divide.
  const covered = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'parent', start: B(10) } },
    { op: 'create', task: { id: 't-1.1', parentTaskId: 't-1', title: 'child', start: B(10) } },
    { op: 'close', id: 't-1.1', atSeq: 41, status: 'done', end: B(40) },
    { op: 'close', id: 't-1', atSeq: 41, status: 'done', end: B(40) },
  ])
  assert.throws(() => planSplit(covered, 't-1', [
    { title: 'a', toSeq: 20 },
    { title: 'b', toSeq: 40 },
  ], { atSeq: 42, nextSurfaceSeq, charsOf: () => 100 }), (error) => error.code === 'split-span' && /sub-task/.test(error.message))
})

test('a run split works the same way (review #89)', () => {
  const event = planGapSplit('gap-10', [
    { title: 'first', toSeq: 21 },
    { title: 'second', toSeq: 40 },
  ], {
    atSeq: 41,
    gapFromSeq: 10,
    gapToSeq: 40,

    nextSurfaceSeq: (seq) => (seq === 10 ? 21 : seq === 21 ? 40 : undefined),
    charsOf: () => 100,
  })
  assert.deepEqual(event.parts.map((part) => [part.fromSeq, part.toSeq]), [[10, 21], [40, 40]])
})

test('an open task’s last part may stop before the surface end (review #93)', () => {
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'running', start: B(10) } },
  ])
  // The split call itself carries the surface end (seq 60), which the model
  // cannot know when it writes the call; the parts stop at 21 and 40.
  const nextSurfaceSeq = (seq) => (seq === 10 ? 21 : seq === 21 ? 40 : seq === 40 ? 60 : undefined)
  const event = planSplit(tree, 't-1', [
    { title: 'first', toSeq: 21 },
    { title: 'second', toSeq: 40 },
  ], { atSeq: 41, nextSurfaceSeq, openEndSeq: 60, charsOf: () => 100 })
  assert.deepEqual(event.parts.map((part) => [part.fromSeq, part.toSeq]), [[10, 21], [40, 40]])
  // The parent resumes at the message after the last part; the tail stays in it.
  assert.deepEqual(event.newParentStart, { atSeq: 41, anchorSeq: 60 })

  test('a split part is a closed slice of history: done and bounded, so it folds on its own (ADR 0021)', () => {
    const opened = [
      { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'big', start: B(10) } },
    ]
    const split = {
      op: 'split',
      atSeq: 41,
      parentId: 't-1',
      newParentStart: { atSeq: 41, anchorSeq: 60 },
      parts: [{ title: 'first', fromSeq: 10, toSeq: 21 }, { title: 'second', fromSeq: 22, toSeq: 59 }],
    }
    const tree = foldTaskEvents([...opened, split])
    const parts = tree.order.filter((id) => id.startsWith('t-1.'))
    assert.deepEqual(parts, ['t-1.1', 't-1.2'])
    for (const id of parts) {
      const part = tree.tasks.get(id)
      // The part's span has ended, so its status must be closed — an open part
      // would sit in the tree as work in progress and never be offered for folding.
      assert.equal(part.status, 'done')
      assert.equal(part.end.anchorSeq, id === 't-1.1' ? 21 : 59)
      assert.equal(part.neverStarted, false)
    }
    assert.deepEqual(tree.tasks.get('t-1').splitInto, ['t-1.1', 't-1.2'])
    assert.deepEqual(tree.tasks.get('t-1').start, { atSeq: 41, anchorSeq: 60 })
  })
})
