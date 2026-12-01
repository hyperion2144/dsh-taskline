import test from 'node:test'
import assert from 'node:assert/strict'

import { CLOSED_TASKS_LIMIT, taskSummary } from '../src/host/summary.js'
import { asArray, boundariesOf, claimableThroughGaps, createTaskTools } from '../src/host/tools.js'
import { foldTaskEvents } from '../src/model/index.js'

const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })

// The tool schemas forbid undeclared fields (additionalProperties: false), and a
// provider validates against them before the handler runs. A field the handler
// reads but the schema omits is a call the model can never make (appendix B-1
// of the Timeline review): a claim sent with fromSeq/toSeq was refused at the
// schema, not by taskline.
test('every field a tool handler reads is declared in its parameter schema', () => {
  const tools = createTaskTools({ settingsOf: () => ({}), planOf: () => { throw new Error('not reached') }, pressureOf: () => null })
  const byName = new Map(tools.map((tool) => [tool.name, tool]))
  const patch = byName.get('task_tasks').parameters.properties.patches.items
  for (const field of ['fromSeq', 'toSeq']) assert.ok(field in patch.properties, `task_tasks patch declares ${field}`)
  const part = byName.get('task_tasks').parameters.properties.splits.items.properties.parts.items
  for (const field of ['fromSeq', 'toSeq', 'endSeq', 'seq']) assert.ok(field in part.properties, `task_tasks split part declares ${field}`)
  assert.deepEqual([...byName.keys()].sort(), ['task_read', 'task_tasks', 'task_tree'], 'the three task tools are registered')
})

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

test('boundaries stop at splitEnd and always offer splitEnd itself (review #107)', () => {
  const steps = [
    { seq: 10, canCut: true },
    { seq: 12, canCut: false },
    { seq: 14, canCut: true },
    { seq: 16, canCut: true },
    { seq: 18, canCut: true },
  ]
  // 18 lies past the task's end (16): the split check refuses it, so it is not offered.
  assert.deepEqual(boundariesOf(steps, 16), [10, 14, 16])
  // splitEnd is offered even when it is no step's seq.
  assert.deepEqual(boundariesOf(steps, 15), [10, 14, 15])
  // A gap (no task end): splitEnd is the unit's own end — nothing is dropped.
  assert.deepEqual(boundariesOf(steps, 18), [10, 14, 16, 18])
})

test('a claim may cover several carved gap pieces in a row, but not across a task or a checkpoint (A2)', () => {
  const nodes = [10, 11, 12, 13, 14, 15, 16, 17]
  const session = { seq: 17, surface: { nodes }, eventAt: (seq) => ({ seq }), snapshotEvents: () => nodes.map((seq) => ({ seq })) }
  const gap = (fromSeq, toSeq) => ({ kind: 'gap', fromSeq, toSeq })
  const task = (fromSeq, toSeq) => ({ kind: 'task', taskId: 't-1', fromSeq, toSeq })
  // An oversized run carved into three pieces: positions 0-2, 3-4, 5-6.
  const plan = { units: [gap(10, 12), gap(13, 14), gap(15, 16), task(17, 17)] }
  // A claim of the whole run, or of the first two pieces, is unattributed conversation.
  assert.equal(claimableThroughGaps(plan, session, 10, 16), true)
  assert.equal(claimableThroughGaps(plan, session, 10, 14), true)
  assert.equal(claimableThroughGaps(plan, session, 13, 16), true)
  // Reaching into the task at the end, or starting outside any piece.
  assert.equal(claimableThroughGaps(plan, session, 10, 17), false)
  assert.equal(claimableThroughGaps(plan, session, 9, 14), false)
  // A checkpoint between two pieces breaks the chain: the gap after it is a different run.
  const split = { units: [gap(10, 12), gap(15, 16)] }
  assert.equal(claimableThroughGaps(split, session, 10, 16), false)
  assert.equal(claimableThroughGaps(split, session, 15, 16), true)
})
