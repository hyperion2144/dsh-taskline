import assert from 'node:assert/strict'
import test from 'node:test'

import { foldTaskEvents } from '../src/model/index.js'
import { cacheLedger, rebilledByFold } from '../src/fold/cost.js'
import { anchorOf, judgeEvents, surfaceHistory, surfaceOf, turnStatus } from '../src/model/surface.js'
import { tasklineProjection } from '../src/projection/index.js'
import { tasklineWire } from '../src/projection/view.js'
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

test('the surface model keeps every node in surface order, replacements included', () => {
  // 8 replaced 4–5 and 9 replaced 6–7: each stands where its range began, and the
  // nodes it shadowed stay behind it, so a folded range can still be read back.
  assert.deepEqual(surfaceOf(LOG).history, [1, 2, 3, 8, 4, 5, 9, 6, 7, 10, 11])
  assert.deepEqual(surfaceHistory(LOG), surfaceOf(LOG).history)
  // A model switch inserts a fresh system row mid-history: seq 9 sits between 2 and 3.
  assert.deepEqual(surfaceHistory([node(1, 'user/message'), node(2, 'user/message'), node(9, 'system/message'), node(3, 'user/message')]), [1, 2, 9, 3])
  // An operation the host would have refused leaves no history to read ranges by.
  assert.equal(surfaceHistory([node(1, 'user/message'), replace(2, 'user/message', 1, 7, { kind: 'x' })]), null)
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

test('a compaction DSH ran without us is shown as external and never counted as our saving', () => {
  const projection = tasklineProjection()
  let state = projection.init()
  // Turn 1 (2–3) folded by the harness itself: a checkpoint with no taskline fold record.
  for (const event of LOG) state = projection.apply(state, event)
  state = projection.apply(state, { seq: 3, type: 'plugin:taskline/event', data: create(3, 't-1', 2) })
  const view = projection.wire.view(state)
  const external = view.folds.filter((fold) => fold.by === 'external')
  assert.equal(external.length, 1)
  assert.equal(external[0].counted, false)
  assert.equal(external[0].atSeq, 8)
  // The range it replaced rides along, so the page can name it.
  assert.deepEqual([external[0].fromSeq, external[0].toSeq], [4, 5])
  // Ours is absent: ct of the ledger stays ours, nothing claims a saving.
  assert.equal(view.folds.filter((fold) => fold.by !== 'external').length, 0)
  assert.equal(external[0].tokens, 0)
  assert.equal(external[0].afterTokens, null)
  // The schema requires tier and rebilled of every row: without them the whole
  // projection fails to parse and the session cannot load (cefd40c regression).
  assert.equal(external[0].tier, 1)
  assert.equal(external[0].rebilled, null)
})

test('the task guidance says the unit is the task: fold whole, close without a size check, split by work', () => {
  for (const locale of ['en', 'zh']) {
    const t = texts(locale)
    // The ceiling is gone: no placeholder, no literal 40000.
    assert.doesNotMatch(t.tools.task_tasks, /\{unitLimit\}/)
    assert.doesNotMatch(t.tools.task_tasks, /\b40000\b/)
    assert.doesNotMatch(t.tools.task_read, /\{unitLimit\}/)
    // splits remain, as an optional by-work division.
    assert.match(t.tools.task_tasks, /2 to 16|2 到 16/)
  }
  // ADR 0021 (2026-12-15): the unit is the task; closing checks no size; the
  // open task's head folds with the note written first.
  assert.match(texts('en').tools.task_tasks, /splits still divides a task \(or a run\) by WORK/)
  assert.match(texts('en').tools.task_tasks, /closing checks no size/)
  assert.match(texts('en').tools.task_tasks, /fold its head: the plan offers the head with its boundary/)
  assert.match(texts('zh').tools.task_tasks, /splits 仍然按工作来拆/)
  assert.match(texts('zh').tools.task_tasks, /关闭也不检查大小/)
  assert.match(texts('zh').tools.task_read, /先写任务备注/)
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

test('a fold re-bills the request after it by what that request sends uncached beyond normal growth', () => {
  const usage = [{ seq: 10, uncached: 4000 }, { seq: 20, uncached: 3900 }, { seq: 40, uncached: 250000 }]
  const events = [{ seq: 30, op: 'fold', atSeq: 30 }]
  // The request before the fold grew by 3,900 uncached tokens; the one after sent 250,000:
  // the fold moved the prefix and the provider re-billed the rest.
  assert.equal(rebilledByFold(events, usage).get(30), 246100)
  // No request after the fold yet: unknown, not zero.
  assert.equal(rebilledByFold(events, usage.slice(0, 2)).get(30), null)
  // A smaller request after the fold re-billed nothing.
  assert.equal(rebilledByFold(events, [{ seq: 10, uncached: 5000 }, { seq: 40, uncached: 4200 }]).get(30), 0)
  // No usage kept: nothing to say.
  assert.equal(rebilledByFold(events, []).size, 0)
  // Folds the same request follows share one re-bill: charged to the first, the
  // rest get 0, so the sum is what folding cost and not once per fold.
  const run = [{ seq: 30, op: 'fold', atSeq: 30 }, { seq: 31, op: 'fold', atSeq: 31 }, { seq: 32, op: 'fold', atSeq: 32 }, { seq: 60, op: 'fold', atSeq: 60 }]
  const shared = rebilledByFold(run, [{ seq: 10, uncached: 1000 }, { seq: 40, uncached: 50000 }, { seq: 55, uncached: 2000 }, { seq: 70, uncached: 30000 }])
  assert.deepEqual([...shared.values()], [49000, 0, 0, 28000])
})

test('the cache ledger splits every miss into new content, the re-bill of a rewrite, and the rest', () => {
  const usage = [
    { seq: 10, input: 100_000, cached: 90_000 },
    { seq: 20, input: 110_000, cached: 104_000 },
    { seq: 40, input: 60_000, cached: 40_000 },
    { seq: 50, input: 62_000, cached: 61_000 },
  ]
  // seq 10: the first request has no growth to compare with: all 10,000 missed is new content.
  // seq 20: 6,000 missed, 10,000 grown: all new content.
  // seq 40: a rewrite landed at 30: 20,000 missed, nothing grown (the request shrank): all re-bill.
  // seq 50: 1,000 missed, 2,000 grown: new content.
  const ledger = cacheLedger(usage, [30])
  assert.deepEqual(ledger, {
    requests: 4, input: 332_000, cached: 295_000, hitRate: Number((295_000 / 332_000).toFixed(4)),
    newContent: 17_000, compRepay: 20_000, other: 0, compShare: Number((20_000 / 332_000).toFixed(4)),
  })
  // input = cached + new content + re-bill + other, on every run.
  assert.equal(ledger.input, ledger.cached + ledger.newContent + ledger.compRepay + ledger.other)
  // Without the rewrite the same miss is the provider's, not compression's.
  assert.deepEqual(cacheLedger(usage, []).compRepay, 0)
  assert.deepEqual(cacheLedger(usage, []).other, 20_000)
  // A miss larger than the growth with no rewrite behind it: the rest is "other" (a cache that expired).
  const expired = cacheLedger([{ seq: 10, input: 100_000, cached: 99_000 }, { seq: 20, input: 105_000, cached: 80_000 }], [])
  assert.deepEqual([expired.newContent, expired.compRepay, expired.other], [6_000, 0, 20_000])
  // Nothing kept: nothing to say.
  assert.deepEqual(cacheLedger([], []), { requests: 0, input: 0, cached: 0, hitRate: null, newContent: 0, compRepay: 0, other: 0, compShare: null })
})

test('the wire carries each fold\'s re-bill, and a later request that changes nothing keeps the view object', () => {
  const projection = tasklineProjection()
  const request = (seq, uncached) => ({ seq, type: 'assistant/message', surfaceOp: 'append', data: { role: 'assistant', content: [], usage: { inputTokens: uncached, outputTokens: 10, cacheReadTokens: 1000 } } })
  let state = projection.init()
  const records = new Map([[3, create(3, 't-1', 2)], [5, close(5, 't-1', 5)], [8, fold(8, 'c1', 't-1')]])
  const log = [
    node(1, 'system/message'),
    node(2, 'user/message'), request(3, 500),
    node(4, 'user/message'), request(5, 700),
    checkpoint(8, 4, 5, 'c1'),
  ]
  for (const event of log) {
    state = projection.apply(state, event)
    const record = records.get(event.seq)
    if (record !== undefined) state = projection.apply(state, { seq: event.seq, type: 'plugin:taskline/event', data: record })
  }
  // The fold landed, no request followed: unknown.
  assert.equal(projection.wire.view(state).folds[0].rebilled, null)
  projection.wire.viewSchema.parse(projection.wire.view(state))
  // The request after the fold re-billed 41,000 beyond the previous growth.
  const after = projection.apply(projection.apply(state, node(10, 'user/message')), request(11, 41700))
  const view = projection.wire.view(after)
  assert.equal(view.folds[0].rebilled, 41000)
  projection.wire.viewSchema.parse(view)
  // A request that follows changes no fold's re-bill, only the ledger: a new view
  // object; read again without a new event, the very same object.
  const later = projection.apply(projection.apply(after, node(12, 'user/message')), request(13, 900))
  assert.equal(projection.wire.view(later).folds[0].rebilled, 41000)
  assert.notEqual(projection.wire.view(later), view)
  assert.equal(projection.wire.view(later), projection.wire.view(later))
})

// The wire schema IS the contract: the host parses the view with it before the
// client sees anything, and zod strips what the schema does not declare. A
// field the view builds but the schema omits never reaches the sidebar — the
// "discarded" tag, the T2/T3 badge and the split chip rendered from fields that
// were silently dropped. This asserts the round trip field by field.
test('every field the wire view builds survives the schema parse', () => {
  const t = (id, parentTaskId, title, seq) => ({ id, parentTaskId, title, start: { atSeq: seq, anchorSeq: seq } })
  const wire = tasklineWire([
    { seq: 2, op: 'create', task: t('t-1', null, 'parent', 2) },
    { seq: 3, op: 'create', task: t('t-1.1', 't-1', 'part one', 3) },
    { seq: 5, op: 'close', id: 't-1.1', atSeq: 5, status: 'done', end: { atSeq: 5, anchorSeq: 5 } },
    { seq: 6, op: 'close', id: 't-1', atSeq: 6, status: 'done', end: { atSeq: 6, anchorSeq: 6 }, note: 'closed' },
    { seq: 7, op: 'split', parentId: 't-1', parts: [{ title: 'part one', fromSeq: 3, toSeq: 5 }, { title: 'part two', fromSeq: 6, toSeq: 6 }] },
    // A discarded fold (small unit, no summary) and a tier-2 distillation.
    { seq: 9, op: 'fold', atSeq: 9, by: 'model', unit: { id: 't-1.1', kind: 'task', taskId: 't-1.1', title: 'part one', fromSeq: 3, toSeq: 5, tokens: 40, afterTokens: 2, by: 'model', discarded: true }, tokens: 40, afterTokens: 2, summary: '', tier: 1 },
    { seq: 11, op: 'fold', atSeq: 11, by: 'engine', unit: { id: 'fold-1', kind: 'summary-group', fromSeq: 8, toSeq: 9, tokens: 30, afterTokens: 5, by: 'engine' }, tokens: 30, afterTokens: 5, summary: 'distilled', tier: 2 },
    { seq: 13, op: 'ccr', atSeq: 13, seq: 4, taskId: 't-1', chars: 900 }
  ], undefined, undefined, undefined, [{ seq: 8, compactionId: 'c-1', fromSeq: 4, toSeq: 5 }])
  const projection = tasklineProjection()
  const out = projection.wire.viewSchema.parse(wire)
  const before = (id) => wire.tasks.find((task) => task.id === id)
  const after = (id) => out.tasks.find((task) => task.id === id)
  // The fixture is sound before the parse says anything: the parent is split
  // into two parts, and the part's fold lies inside the tier-2 distillation.
  assert.ok(before('t-1').splitInto.includes('t-1.2') && before('t-1').splitInto.includes('t-1.3'), 'the split names the parts it created')
  assert.equal(before('t-1.1').distilledInto, 'fold-1')
  for (const id of ['t-1', 't-1.1']) {
    assert.deepEqual(after(id).segments, before(id).segments, `task.segments reaches the client (${id})`)
    assert.deepEqual(after(id).splitInto, before(id).splitInto, `task.splitInto reaches the client (${id})`)
    assert.equal(after(id).distilledInto, before(id).distilledInto, `task.distilledInto reaches the client (${id})`)
  }
  const folds = out.folds
  assert.equal(folds.find((fold) => fold.unitId === 'fold-1').tier, 2, 'fold.tier reaches the client')
  assert.equal(folds.find((fold) => fold.unitId === 't-1.1').units[0].discarded, true, 'unit.discarded reaches the client')
  assert.deepEqual(out.ccrs, wire.ccrs, 'view.ccrs reaches the client')
  assert.equal(out.ccrs.length, 1)
  const external = folds.find((fold) => fold.kind === 'external')
  assert.equal(external.tier, 1, 'external.tier reaches the client')
  assert.equal(external.rebilled, null, 'external.rebilled reaches the client')
})
