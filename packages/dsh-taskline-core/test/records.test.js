import assert from 'node:assert/strict'
import test from 'node:test'

import { buildTree, readEvents, setRecordReader } from '../src/records.js'

// The records module reads taskline records off the session log through the
// host's `pluginRecordOf`. Without the host package (every unit test, every
// headless run) that import is undefined, and `readEvents` / `buildTree` failed
// on it — so the one cached tree every host tool shares had no test at all.
// The built-in reader follows the host's rule: an ignorable event whose type
// is a plugin record name.

const record = (seq, op, data, extra = {}) => ({ seq, type: 'plugin:taskline/event', ignorable: true, data: { op, ...data }, ...extra })

/** A session whose log is an array the test appends to; `seq` is the next free number. */
function sessionOf(log, surfaceSeqs) {
  return {
    surface: { nodes: surfaceSeqs },
    get seq() { return log.length },
    eventAt: (seq) => log[seq],
    snapshotEvents: () => [...log],
  }
}

test('buildTree caches per session until a record lands, then folds the new one in', () => {
  const log = [{ seq: 0, type: 'system/message', data: { role: 'system', content: [] } }]
  const surface = [0]
  const session = sessionOf(log, surface)
  const first = buildTree(session)
  assert.equal(first.tasks.size, 0)
  // Nothing landed: the very same tree object, not a refold.
  assert.equal(buildTree(session), first)
  log.push(record(1, 'create', { task: { id: 't-1', parentTaskId: null, title: 'one', start: { atSeq: 1, anchorSeq: 1 } } }))
  surface.push(1)
  const second = buildTree(session)
  assert.notEqual(second, first, 'a new record is a new version')
  assert.equal(second.tasks.get('t-1').status, 'active')
  assert.equal(buildTree(session), second, 'and stable again until the next one')
  log.push(record(2, 'close', { id: 't-1', atSeq: 2, status: 'done', end: { atSeq: 2, anchorSeq: 2 } }))
  surface.push(2)
  assert.equal(buildTree(session).tasks.get('t-1').status, 'done')
})

test('readEvents follows the host rule: only ignorable events with a plugin record type are records', () => {
  const log = [
    record(1, 'create', { task: { id: 't-1', parentTaskId: null, title: 'one', start: { atSeq: 1, anchorSeq: 1 } } }),
    // Same shape, but not ignorable: a surface event that happens to carry the type.
    record(2, 'close', { id: 't-1', atSeq: 2, status: 'done', end: { atSeq: 2, anchorSeq: 2 } }, { ignorable: false }),
    // Ignorable, but not a plugin record name.
    { seq: 3, type: 'assistant/message', ignorable: true, data: {} },
  ]
  const session = sessionOf(log, [1, 2, 3])
  assert.deepEqual(readEvents(session).map((event) => event.op), ['create'])
  assert.equal(buildTree(session).tasks.get('t-1').status, 'active')
})

test('a test can supply the record reader the host would (setRecordReader)', () => {
  const log = [{ seq: 1, type: 'plugin:taskline/event', marked: true, data: { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: { atSeq: 1, anchorSeq: 1 } } } }]
  const session = sessionOf(log, [1])
  assert.equal(readEvents(session).length, 0, 'without `ignorable` the built-in rule does not read it')
  setRecordReader((event) => event.marked === true ? { type: event.type, seq: event.seq, data: event.data } : undefined)
  try {
    assert.equal(readEvents(session).length, 1)
    assert.equal(buildTree(session).tasks.size, 1)
  } finally {
    setRecordReader(null)
  }
  assert.equal(readEvents(session).length, 0, 'null restores the built-in rule')
})
