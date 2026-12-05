import assert from 'node:assert/strict'
import test from 'node:test'

import { foldTaskEvents } from '../src/model/index.js'
import { anchorOf, judgeEvents, surfaceOf, turnStatus } from '../src/model/surface.js'
import { tasklineProjection } from '../src/projection/index.js'
import { texts } from '../src/host/i18n.js'
import { taskStateText } from '../src/host/state-text.js'

/** A surface event as the host logs it. */
const node = (seq, type, extra = {}) => ({ seq, type, surfaceOp: 'append', ...extra })
/** A replacement of a surface range: a checkpoint, a rewind placeholder, an in-place rewrite. */
const replace = (seq, type, startSeq, endSeq, source) => ({
  seq,
  type,
  surfaceOp: { op: 'replace', startSeq, endSeq },
  sourceEventSeqs: Array.from({ length: endSeq - startSeq + 1 }, (_, index) => startSeq + index),
  data: { role: 'user', content: [], source },
})
const checkpoint = (seq, startSeq, endSeq, compactionId) => replace(seq, 'user/message', startSeq, endSeq, { kind: 'compact-checkpoint', compactionId })
const rewind = (seq, startSeq, endSeq) => replace(seq, 'user/message', startSeq, endSeq, { kind: 'dsh-rewind' })
const create = (seq, id, anchorSeq) => ({ seq, op: 'create', task: { id, parentTaskId: null, title: id, start: { atSeq: seq, anchorSeq } } })
const close = (seq, id, anchorSeq) => ({ seq, op: 'close', id, atSeq: seq, status: 'done', end: { atSeq: seq, anchorSeq } })
const fold = (seq, compactionId, unit) => ({ seq, op: 'fold', atSeq: seq, by: 'engine', unit: { id: unit, kind: 'task', taskId: unit, fromSeq: 1, toSeq: 2 }, tokens: 10, afterTokens: 1, summary: 's', compactionId })

/** Turn 1 (2–3), turn 2 (4–5) folded into checkpoint 8, turn 3 (6–7) rewound by 9, turn 4 (10–11). */
const LOG = [
  node(1, 'system/message'),
  node(2, 'user/message'), node(3, 'assistant/message'),
  node(4, 'user/message'), node(5, 'assistant/message'),
  node(6, 'user/message'), node(7, 'assistant/message'),
  checkpoint(8, 4, 5, 'c1'),
  rewind(9, 6, 7),
  node(10, 'user/message'), node(11, 'assistant/message'),
]

test('the surface model mirrors the host fold: appends, a replacement, and what it shadowed', () => {
  const surface = surfaceOf(LOG)
  assert.deepEqual(surface.nodes, [1, 2, 3, 8, 9, 10, 11])
  assert.deepEqual(surface.order, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  assert.equal(surface.shadow[4], 8)
  assert.equal(surface.shadow[7], 9)
  assert.deepEqual(surface.meta[8], { type: 'user/message', sourceKind: 'compact-checkpoint', compactionId: 'c1', shadowed: 2 })
  assert.equal(anchorOf(surface, 5), 5)
  assert.equal(anchorOf(surface, 8), 8)
  assert.equal(anchorOf(surface, 0), undefined)
})

test('a turn undone by another plugin leaves the tree, the ledger and the root slot; the log keeps its events', () => {
  const events = [
    create(3, 't-1', 2), close(5, 't-1', 5), fold(8, 'c1', 't-1'),
    create(7, 't-2', 6),
    { seq: 9, op: 'nudge', pressure: 0.7, atSeq: 9 },
  ]
  const { effective, undoneFolds } = judgeEvents(events, surfaceOf(LOG))
  // t-2 was created in the rewound turn: the model has no memory of it, so it is not in force.
  assert.deepEqual(effective.map((event) => event.op), ['create', 'close', 'fold', 'nudge'])
  assert.deepEqual(undoneFolds, [])
  const tree = foldTaskEvents(effective)
  assert.deepEqual(tree.order, ['t-1'])
  assert.equal(tree.openRootId, null)
})

test('a taskline fold summary stands in for the turn it folded; a foreign checkpoint does not', () => {
  const surface = surfaceOf(LOG)
  assert.equal(turnStatus(surface, 4, null), 'represented')
  // Without the fold record the checkpoint is nobody's: the content counts as gone.
  assert.equal(turnStatus(surface, 4, new Set()), 'void')
  assert.equal(turnStatus(surface, 4, new Set(['c1'])), 'represented')
})

test('a checkpoint that a rewind removed takes the content it stood for with it, and the fold is reported', () => {
  const log = [...LOG, rewind(12, 8, 11)]
  const surface = surfaceOf(log)
  assert.deepEqual(surface.nodes, [1, 2, 3, 12])
  const events = [create(4, 't-1', 4), close(5, 't-1', 5), fold(8, 'c1', 't-1'), create(10, 't-3', 10)]
  const { effective, undoneFolds } = judgeEvents(events, surface)
  assert.deepEqual(effective, [])
  assert.deepEqual(undoneFolds.map((event) => event.unit.id), ['t-1'])
})

test('one node swapped for one node is an in-place rewrite: the turn stays in force', () => {
  const pruned = replace(12, 'tool/result', 11, 11, { kind: 'tool' })
  const surface = surfaceOf([...LOG, node(11.5, 'tool/result'), pruned])
  assert.equal(turnStatus(surface, 11.5, new Set()), 'live')
})

test('a re-folded checkpoint still represents its content through the newer checkpoint', () => {
  const log = [...LOG, checkpoint(12, 2, 9, 'c2')]
  const surface = surfaceOf(log)
  assert.deepEqual(surface.nodes, [1, 12, 10, 11])
  const events = [create(3, 't-1', 2), fold(8, 'c1', 'gap-4'), fold(12, 'c2', 'gap-2')]
  const { effective } = judgeEvents(events, surface)
  assert.deepEqual(effective.map((event) => event.op), ['create', 'fold', 'fold'])
  assert.equal(turnStatus(surface, 2, new Set(['c1', 'c2'])), 'represented')
})

test('a fold over a rewind marker does not revive the undone turn; a re-folded checkpoint still stands for its own content', () => {
  // The later fold spans the first checkpoint and the rewind marker (8–9).
  const surface = surfaceOf([...LOG, checkpoint(12, 8, 9, 'c2')])
  assert.deepEqual(surface.nodes, [1, 2, 3, 12, 10, 11])
  const events = [create(4, 't-1', 4), fold(8, 'c1', 't-1'), create(7, 't-2', 6), fold(12, 'c2', 'gap-8')]
  const { effective } = judgeEvents(events, surface)
  assert.deepEqual(effective.map((event) => event.op), ['create', 'fold', 'fold'])
  assert.equal(turnStatus(surface, 4, new Set(['c1', 'c2'])), 'represented')
  assert.equal(turnStatus(surface, 6, new Set(['c1', 'c2'])), 'void')
})

test('a marker that replaced a single node is a rewind, not an in-place rewrite', () => {
  const surface = surfaceOf([...LOG, node(12, 'user/message'), rewind(13, 12, 12)])
  assert.equal(turnStatus(surface, 12, new Set()), 'void')
  assert.equal(turnStatus(surface, 11, new Set()), 'live')
})

test('the projection follows the surface: an undone turn drops out of the wire, and an unchanged view keeps its reference', () => {
  const projection = tasklineProjection()
  projection.stateSchema.parse({ events: [], surface: { nodes: [], order: [], shadow: {}, meta: {} } })
  let state = projection.init()
  const records = new Map([[3, create(3, 't-1', 2)], [5, close(5, 't-1', 5)], [7, create(7, 't-2', 6)], [8, fold(8, 'c1', 't-1')]])
  for (const event of LOG) {
    state = projection.apply(state, event)
    const record = records.get(event.seq)
    if (record !== undefined) state = projection.apply(state, { seq: event.seq, type: 'plugin:taskline/event', data: record })
  }
  const view = projection.wire.view(state)
  projection.wire.viewSchema.parse(view)
  assert.deepEqual(view.tasks.map((task) => task.id), ['t-1'])
  assert.equal(view.openRootId, null)
  // A further surface event that undoes nothing keeps the very same view object.
  const next = projection.apply(projection.apply(state, node(12, 'user/message')), node(13, 'assistant/message'))
  assert.equal(projection.wire.view(next), view)
})

test('the injected state names the summaries the model can no longer see', () => {
  const t = texts('en')
  const tree = foldTaskEvents([])
  const text = taskStateText(tree, { t, hidden: [{ seq: 8, op: 'fold', unit: { id: 't-1', title: 'one' } }] })
  assert.match(text, /no longer in the context/)
  assert.match(text, /recall a unit/)
  assert.match(text, /- t-1: one/)
  assert.doesNotMatch(taskStateText(tree, { t }), /no longer in the context/)
  assert.match(texts('zh').ghostTask, /毫无印象/)
  assert.match(texts('en').ghostTask, /conversation was rewound/)
})
