import test from 'node:test'
import assert from 'node:assert/strict'

import { TaskRuleError, foldTaskEvents, planPatches } from '../src/model/index.js'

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
