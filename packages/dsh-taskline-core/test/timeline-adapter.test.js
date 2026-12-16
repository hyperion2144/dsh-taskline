import assert from 'node:assert/strict'
import test from 'node:test'

import { deriveLifecycles } from '../src/timeline/derive.js'
import { assignNumbers } from '../src/timeline/numbering.js'
import { timelineLogOf } from '../src/timeline/records.js'
import { setTimelineLive, timelineTasksOf } from '../src/timeline/index.js'
import { buildTree } from '../src/records.js'

// Timeline owns the tasks in 0.3.0; these tests pin the seam that derives
// taskline's tree from Timeline's records. The record shapes follow
// packages/experimental/timeline/src/records.ts — when that format changes,
// these fail first (plan §6.9 risk table).

const task = (id, parent, title, status, extra = {}) => ({
  id, parent, title, description: '', status,
  done: [0, 1], timeShare: 1, remaining: null, mode: 'serial',
  note: '', details: '', priority: null, createdAt: 0, updatedAt: 0, ...extra,
})
const tree = (id, tasks) => ({ id, title: `tree ${id}`, description: '', tasks, createdAt: 0 })
const snapshot = (seq, callId, tasks) => ({ seq, type: 'plugin:timeline/tree', ignorable: true, data: { version: 1, sessionId: 's', callId, tree: tree('t1', tasks) }, anchorSeq: seq })
const removed = (seq, treeId) => ({ seq, type: 'plugin:timeline/remove', ignorable: true, data: { version: 1, sessionId: 's', treeId }, anchorSeq: seq })

const callRecord = (seq, callId, name = 'timeline_tasks') => ({ seq, type: 'tool/call', data: { callId, name } })
const resultRecord = (seq, callId) => ({ seq, type: 'tool/result', data: { message: { role: 'tool', source: { kind: 'tool', callId }, toolCallId: callId, content: [{ type: 'text', text: 'ok' }] } } })
const humanRow = (seq, text) => ({ seq, type: 'user/message', data: { message: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text }] } } })
const systemRow = (seq) => ({ seq, type: 'system/message', data: { role: 'system', content: [] } })
const turnStart = (seq, turn) => ({ seq, type: 'turn/start', data: { turn } })

/** A session whose log is an array the test appends to; `seq` is the next free number. */
function sessionOf(log, surfaceSeqs) {
  return {
    surface: { nodes: surfaceSeqs },
    get seq() { return log.length },
    eventAt: (seq) => log[seq],
    snapshotEvents: () => [...log],
  }
}

test('a planned task that starts and closes owns one segment', () => {
  const { tasks: derived } = deriveLifecycles([
    snapshot(10, 'c1', [task('p1', null, 'one', 'pending')]),
    snapshot(20, 'c2', [task('p1', null, 'one', 'active')]),
    snapshot(30, 'c3', [task('p1', null, 'one', 'done')]),
  ])
  const one = derived.get('p1')
  assert.equal(one.status, 'done')
  assert.equal(one.neverStarted, false)
  assert.deepEqual(one.segments, [
    { start: { atSeq: 20, anchorSeq: 20 }, end: { atSeq: 30, anchorSeq: 30 } },
  ])
})

test('handover: a newer active task ends the older active task\'s segment', () => {
  const { tasks: derived } = deriveLifecycles([
    snapshot(10, 'c1', [task('a', null, 'first', 'active')]),
    snapshot(20, 'c2', [task('a', null, 'first', 'active'), task('b', null, 'second', 'active')]),
    snapshot(30, 'c3', [task('a', null, 'first', 'active'), task('b', null, 'second', 'done')]),
    // The first task never leaves `active` in the snapshots, so its content
    // between 20 and 30 belongs to `b`: no auto reopen while it stays active.
    snapshot(40, 'c4', [task('a', null, 'first', 'active')]),
    // A real leave (paused) and return opens the next segment.
    snapshot(50, 'c5', [task('a', null, 'first', 'paused')]),
    snapshot(60, 'c6', [task('a', null, 'first', 'active')]),
  ])
  const first = derived.get('a')
  assert.deepEqual(first.segments, [
    { start: { atSeq: 10, anchorSeq: 10 }, end: { atSeq: 20, anchorSeq: 20 } },
    { start: { atSeq: 60, anchorSeq: 60 } },
  ])
  const second = derived.get('b')
  assert.deepEqual(second.segments, [{ start: { atSeq: 20, anchorSeq: 20 }, end: { atSeq: 30, anchorSeq: 30 } }])
})

test('a child starting does not end its parent\'s segment', () => {
  const { tasks: derived } = deriveLifecycles([
    snapshot(10, 'c1', [task('root', null, 'root', 'active')]),
    snapshot(20, 'c2', [task('root', null, 'root', 'active'), task('kid', 'root', 'kid', 'active')]),
  ])
  assert.equal(derived.get('root').segments.length, 1)
  assert.equal(derived.get('root').segments[0].end, undefined)
  assert.deepEqual(derived.get('kid').segments, [{ start: { atSeq: 20, anchorSeq: 20 } }])
})

test('a task closed without ever starting is neverStarted and owns no segment', () => {
  const { tasks: derived } = deriveLifecycles([
    snapshot(10, 'c1', [task('p1', null, 'one', 'pending')]),
    snapshot(20, 'c2', [task('p1', null, 'one', 'done')]),
  ])
  const one = derived.get('p1')
  assert.equal(one.neverStarted, true)
  assert.deepEqual(one.segments, [])
})

test('a closed task that returns to active opens a second segment', () => {
  const { tasks: derived } = deriveLifecycles([
    snapshot(10, 'c1', [task('p1', null, 'one', 'active')]),
    snapshot(20, 'c2', [task('p1', null, 'one', 'done')]),
    snapshot(30, 'c3', [task('p1', null, 'one', 'active')]),
  ])
  const one = derived.get('p1')
  assert.equal(one.segments.length, 2)
  assert.equal(one.segments[0].end.atSeq, 20)
  assert.equal(one.segments[1].start.atSeq, 30)
})

test('removing a tree closes its open tasks at the removal', () => {
  const { tasks: derived } = deriveLifecycles([
    snapshot(10, 'c1', [task('p1', null, 'one', 'active')]),
    removed(20, 't1'),
  ])
  const one = derived.get('p1')
  assert.equal(one.status, 'retired')
  assert.deepEqual(one.segments, [{ start: { atSeq: 10, anchorSeq: 10 }, end: { atSeq: 20, anchorSeq: 20 } }])
})

test('ids: roots by first appearance past the base, children extend the parent, orphans root', () => {
  const { tasks: derived } = deriveLifecycles([
    snapshot(10, 'c1', [
      task('r1', null, 'root', 'active'),
      task('r2', null, 'second', 'pending'),
      task('k1', 'r1', 'kid', 'pending'),
      task('k2', 'r1', 'kid two', 'pending'),
      task('ghost', 'missing', 'orphan', 'pending'),
    ]),
  ])
  const numbers = assignNumbers(derived, { baseRoot: 3 })
  assert.deepEqual(Object.fromEntries(numbers), {
    r1: 't-4',
    r2: 't-5',
    k1: 't-4.1',
    k2: 't-4.2',
    ghost: 't-6',
  })
})

test('records: anchors come from the call\'s tool result, non-records are skipped, reads cache', () => {
  const log = [
    systemRow(0),
    callRecord(1, 'c1'),
    resultRecord(2, 'c1'),
    snapshot(3, 'c1', [task('p1', null, 'one', 'active')]),
    // Not ignorable: a surface event that happens to carry the record type.
    { seq: 4, type: 'plugin:timeline/select', ignorable: false, data: { version: 1, sessionId: 's', callId: 'x', treeId: 't1' } },
    // A report never moves a task's content: not read.
    { seq: 5, type: 'plugin:timeline/report', ignorable: true, data: { version: 1 } },
  ]
  const session = sessionOf(log, [0, 2])
  const first = timelineLogOf(session)
  assert.equal(first.records.length, 1)
  assert.equal(first.records[0].anchorSeq, 2, 'the anchor is the result, not the record')
  assert.equal(first.calls.get('c1'), 1)
  assert.equal(first.results.get('c1'), 2)
  assert.equal(timelineLogOf(session), first, 'cached per session revision')
  log.push(snapshot(6, 'c2', [task('p1', null, 'one', 'done')]))
  assert.notEqual(timelineLogOf(session), first)
})

test('assembly: root starts at its turn\'s opening message, child at the update, ids positional', () => {
  const log = [
    systemRow(0),
    turnStart(1, 'turn-1'),
    humanRow(2, 'go'),
    callRecord(3, 'c1'),
    resultRecord(4, 'c1'),
    {
      seq: 5, type: 'plugin:timeline/tree', ignorable: true, data: {
        version: 1, sessionId: 's', callId: 'c1', tree: tree('t1', [
          task('r1', null, 'root', 'active', { note: 'hello' }),
          task('k1', 'r1', 'kid', 'active'),
        ])
      }
    },
  ]
  const session = sessionOf(log, [0, 2, 4])
  const derived = timelineTasksOf(session, { baseRoot: 0 })
  assert.notEqual(derived, null)
  const root = derived.tasks.get('t-1')
  assert.equal(root.parentTaskId, null)
  assert.equal(root.status, 'active')
  assert.equal(root.note, 'hello')
  // The stream stops mentioning the tree here and no host probe says Timeline
  // is alive: the still-active segments close at that last observation.
  assert.deepEqual(root.segments, [{ start: { atSeq: 5, anchorSeq: 2 }, end: { atSeq: 5, anchorSeq: 4 } }], 'the root starts at the human message, not the update')
  assert.equal(root.start.anchorSeq, 2)
  assert.deepEqual(root.foldedRanges, [])
  assert.deepEqual(root.splitInto, [])
  const kid = derived.tasks.get('t-1.1')
  assert.equal(kid.parentTaskId, 't-1')
  assert.deepEqual(kid.segments, [{ start: { atSeq: 5, anchorSeq: 4 }, end: { atSeq: 5, anchorSeq: 4 } }])
  assert.equal(derived.openRootId, 't-1')
  assert.equal(derived.order[0], 't-1')
  assert.equal(derived.order[1], 't-1.1')

  // While the host says Timeline is running, the same tree keeps its open
  // segments: quiet snapshots are not proof the work stopped.
  setTimelineLive(() => true)
  try {
    const live = timelineTasksOf(session, { baseRoot: 0 })
    assert.deepEqual(live.tasks.get('t-1').segments, [{ start: { atSeq: 5, anchorSeq: 2 } }])
  } finally {
    setTimelineLive(null)
  }
})

test('assembly: no Timeline records means null, and the caller keeps its own records', () => {
  const log = [systemRow(0)]
  assert.equal(timelineTasksOf(sessionOf(log, [0]), { baseRoot: 0 }), null)
})

test('buildTree merges the derived tree beside the engine records, ids past the old roots', () => {
  const log = [
    systemRow(0),
    { seq: 1, type: 'plugin:taskline/event', ignorable: true, data: { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'old', start: { atSeq: 1, anchorSeq: 1 } } } },
    { seq: 2, type: 'plugin:taskline/event', ignorable: true, data: { op: 'close', id: 't-1', atSeq: 2, status: 'done', end: { atSeq: 2, anchorSeq: 2 } } },
    { seq: 3, type: 'plugin:taskline/event', ignorable: true, data: { op: 'fold', unit: { id: 't-1', kind: 'task', taskId: 't-1', fromSeq: 1, toSeq: 2 }, by: 'model', tokens: 10, afterTokens: 2, summary: 'old', compactionId: 'c-1', tier: 1, atSeq: 2 } },
    callRecord(4, 'c1'),
    resultRecord(5, 'c1'),
    {
      seq: 6, type: 'plugin:timeline/tree', ignorable: true, data: {
        version: 1, sessionId: 's', callId: 'c1', tree: tree('t1', [
          task('r1', null, 'fresh', 'active'),
        ])
      }
    },
  ]
  const session = sessionOf(log, [0, 5])
  const merged = buildTree(session)
  // §6.7: 0.2 task events are gone — the old task does not survive; its fold record does.
  assert.equal(merged.folds.length, 1, 'fold records keep landing')
  // With no old task left, the derived root takes the first number.
  const fresh = merged.tasks.get('t-1')
  assert.notEqual(fresh, undefined, 'the derived root is numbered past the engine records')
  assert.equal(fresh.title, 'fresh')
  assert.notEqual(fresh.foldState, undefined, 'foldState is computed for merged tasks too')
  assert.equal(merged.openRootId, 't-1')
})
