import test from 'node:test'
import assert from 'node:assert/strict'

import { CLOSED_TASKS_LIMIT, taskSummary } from '../src/host/summary.js'
import { asArray } from '../src/host/tools.js'
import { foldTaskEvents } from '../src/model/index.js'

const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })

test('tool results carry every open task and only the most recent closed ones', () => {
  const events = []
  let seq = 2
  for (let index = 1; index <= 30; index += 1) {
    events.push({ op: 'create', task: { id: `t-${index}`, parentTaskId: null, title: `task ${index}`, start: B(seq) } })
    events.push({ op: 'close', id: `t-${index}`, atSeq: seq + 1, status: 'done', end: B(seq + 1) })
    seq += 2
  }
  events.push({ op: 'create', task: { id: 't-31', parentTaskId: null, title: 'open one', start: B(seq) } })
  const tree = foldTaskEvents(events)
  const summary = taskSummary(tree)
  assert.equal(summary.omitted, 10)
  assert.equal(summary.tasks.length, CLOSED_TASKS_LIMIT + 1)
  assert.equal(summary.tasks.at(-1).id, 't-31')
  assert.equal(summary.tasks[0].id, 't-11')
  // A touched task comes even when it is old and closed.
  const touched = taskSummary(tree, { touch: ['t-3'] })
  assert.equal(touched.omitted, 9)
  assert.ok(touched.tasks.some((task) => task.id === 't-3'))
})

test('a write returns only what it touched plus open tasks: closed history is counted, not listed', () => {
  const events = []
  let seq = 2
  for (let index = 1; index <= 20; index += 1) {
    events.push({ op: 'create', task: { id: `t-${index}`, parentTaskId: null, title: `task ${index}`, start: B(seq) } })
    events.push({ op: 'close', id: `t-${index}`, atSeq: seq + 1, status: 'done', end: B(seq + 1) })
    seq += 2
  }
  const tree = foldTaskEvents(events)
  const written = taskSummary(tree, { touch: ['t-4'], limit: 0 })
  assert.deepEqual(written.tasks.map((task) => task.id), ['t-4'])
  assert.equal(written.omitted, 19)
})

test('an array argument that arrives as JSON text is parsed; anything else is refused (review #85)', () => {
  assert.deepEqual(asArray(undefined, 'splits'), [])
  assert.deepEqual(asArray([{ id: 't-1' }], 'splits'), [{ id: 't-1' }])
  assert.deepEqual(asArray('[{"id":"t-1","parts":[]}]', 'splits'), [{ id: 't-1', parts: [] }])
  assert.throws(() => asArray('not json', 'splits'), (error) => error.code === 'bad-shape')
  assert.throws(() => asArray('{"id":"t-1"}', 'splits'), (error) => error.code === 'bad-shape')
  assert.throws(() => asArray(42, 'splits'), (error) => error.code === 'bad-shape')
})
