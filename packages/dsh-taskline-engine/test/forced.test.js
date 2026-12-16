import test from 'node:test'
import assert from 'node:assert/strict'

import { estimateTokens, originalText } from 'dsh-taskline-core/recall'
import { foldUnit, NotSmallerError } from '../src/fold/unit.js'
import { TRUNCATED_NOTE, truncatedSection, truncateText, isTruncatedCheckpoint } from '../src/fold/truncate.js'
import { callMessageOf, isReleased, projectRelease, RELEASED_SUMMARY } from '../src/host/release.js'
import { pagePassages } from '../src/host/recall-page.js'
import { pruneToolResults } from '../src/policy/prune.js'
import { meterFor, platform, sessionOf } from './support/fakes.js'

test('truncateText keeps the first lines within a budget and cuts a single long line by characters', () => {
  assert.equal(truncateText('short', 100), 'short')
  const text = ['line one', 'line two'].join('\n')
  assert.equal(truncateText(text, 100), text)
  // 60 characters are 20 tokens a line: the first line fits a budget of 25, the second does not.
  assert.equal(truncateText(['a'.repeat(60), 'b'.repeat(60)].join('\n'), 25), 'a'.repeat(60))
  // One line larger than the whole budget is cut by characters, inside the budget.
  const one = truncateText('z'.repeat(900), 12)
  assert.ok(one.length > 0 && estimateTokens(one) <= 12)
  assert.equal(truncateText('anything', 0), '')
  assert.equal(truncateText(undefined, 10), '')
})

test('a truncated section keeps the first part of the unit, ends with the note, and stays below the unit', () => {
  const original = ['[seq 1 · user]', ...Array.from({ length: 40 }, (_, index) => `line ${index} ${'a'.repeat(60)}`)].join('\n')
  const cut = truncatedSection(original, estimateTokens(original), 500)
  assert.equal(cut.fits, true)
  assert.ok(cut.body.startsWith('[seq 1 · user]'))
  assert.ok(cut.body.endsWith(TRUNCATED_NOTE))
  assert.ok(cut.tokens < estimateTokens(original))
  // The transaction compares the checkpoint with the route price: a lower one lowers the budget.
  const tighter = truncatedSection(original, estimateTokens(original), 300)
  assert.ok(tighter.tokens < cut.tokens)
  assert.equal(tighter.fits, true)
  // Nothing to cut, or a unit smaller than the note itself.
  assert.equal(truncatedSection('', 0, undefined).fits, false)
  assert.equal(truncatedSection('tiny', estimateTokens('tiny'), 2).fits, false)
})

/** A summarizer that answers a fixed checkpoint text, counting its calls. */
function summarizer(text) {
  const state = { calls: 0 }
  const summarize = async () => {
    state.calls += 1
    return { summary: [{ type: 'text', text }], provider: 'p', model: 'm' }
  }
  return { state, summarize }
}

function depsOf(summarize, records) {
  return { platform, meter: meterFor(500), summarize, recover: () => false, record: (_session, event) => records.push(event) }
}

test('the forced fold truncates a unit no summary made smaller, and says so in the record', async () => {
  const session = sessionOf({ count: 6, tokens: 500 })
  const unit = { id: 't-1', kind: 'task', taskId: 't-1', title: 'one', fromSeq: 2, toSeq: 4 }
  const original = originalText(session, 2, 4)
  const { state, summarize } = summarizer(`## t-1 one\n${'L'.repeat(9000)}`)
  const records = []
  const agent = { session }
  // Without the force the unit stays: nothing is smaller, nothing folds, nothing is appended.
  await assert.rejects(foldUnit(depsOf(summarize, records), session, agent, unit, { owner: 'current-turn' }, {}), (error) => error instanceof NotSmallerError && error.code === 'NOT_SMALLER')
  assert.equal(state.calls, 1)
  assert.deepEqual(records, [])
  assert.equal(session.snapshotEvents().length, 7)
  // With it, the unit's own first part stands in for the summary.
  const outcome = await foldUnit(depsOf(summarize, records), session, agent, unit, { owner: 'current-turn', force: true }, { trigger: 'pressure' })
  assert.deepEqual(outcome.folded, ['t-1'])
  assert.deepEqual(outcome.truncated, ['t-1'])
  assert.deepEqual(outcome.excluded, [])
  assert.equal(state.calls, 2)
  assert.equal(records.length, 1)
  assert.equal(records[0].op, 'fold')
  assert.equal(records[0].by, 'engine')
  assert.equal(records[0].trigger, 'pressure')
  assert.equal(records[0].unit.id, 't-1')
  assert.equal(records[0].unit.truncated, true)
  assert.equal(records[0].units, undefined)
  assert.ok(records[0].unit.summary.endsWith(TRUNCATED_NOTE))
  assert.ok(estimateTokens(records[0].unit.summary) < estimateTokens(original))
  // The unit's size is the one the foldable list shows (the node price, review #70),
  // not the text estimate the truncation compared against.
  assert.equal(records[0].unit.tokens, 1500)
  assert.deepEqual(records[0].span, { fromSeq: 2, toSeq: 4 })
  // The transaction closed, and the span is one checkpoint on the surface.
  assert.equal(session.snapshotEvents().at(-1).type, 'compaction/end')
  assert.deepEqual(session.surface.nodes, [1, outcome.result.checkpointSeq, 5, 6])
})

test('a section is compared with its unit in the list\'s yardstick: both sides take the calibration factor (review #75)', async () => {
  const unit = { id: 't-1', kind: 'task', taskId: 't-1', title: 'one', fromSeq: 2, toSeq: 4 }
  // The unit is listed at 1,500 (three nodes at 500); the section is 1,100 as text.
  const text = `## t-1 one\n${'L'.repeat(3289)}`
  assert.equal(estimateTokens(text), 1100)
  const { summarize } = summarizer(text)
  // The provider counts one and a half of the text estimate: the section reads
  // 1,650 against the unit's 1,500 and the unit stays (a 1,012-token summary for
  // an 881-token unit came back the same way).
  const scaled = sessionOf({ count: 6, tokens: 500 })
  const records = []
  await assert.rejects(
    foldUnit({ ...depsOf(summarize, records), meter: meterFor(500, 1.5) }, scaled, { session: scaled }, unit, { owner: 'current-turn' }, {}),
    (error) => error instanceof NotSmallerError && error.code === 'NOT_SMALLER',
  )
  assert.deepEqual(records, [])
  // Without a factor to apply, the same section is smaller than the unit, and the
  // record quotes both sides as text.
  const plain = sessionOf({ count: 6, tokens: 500 })
  const outcome = await foldUnit(depsOf(summarize, records), plain, { session: plain }, unit, { owner: 'current-turn' }, {})
  assert.deepEqual(outcome.folded, ['t-1'])
  assert.equal(records[0].unit.tokens, 1500)
  // The checkpoint carries the unit's heading over the section, so the record's
  // `afterTokens` is the heading and the section together, as text.
  assert.equal(records[0].unit.afterTokens, estimateTokens(`## t-1 one\n${text}`))
  // A section that stays under the unit with the factor applied folds, quoted in
  // the list's yardstick.
  const small = summarizer(`## t-1 one\n${'L'.repeat(2689)}`)
  const third = sessionOf({ count: 6, tokens: 500 })
  const folded = await foldUnit({ ...depsOf(small.summarize, records), meter: meterFor(500, 1.5) }, third, { session: third }, unit, { owner: 'current-turn' }, {})
  assert.deepEqual(folded.folded, ['t-1'])
  assert.equal(records.at(-1).unit.afterTokens, Math.ceil(estimateTokens(`## t-1 one\n## t-1 one\n${'L'.repeat(2689)}`) * 1.5))
})

test('a span the engine already found it cannot make smaller is truncated without being written again; one too small for even that stays', async () => {
  const unit = { id: 't-1', kind: 'task', taskId: 't-1', title: 'one', fromSeq: 2, toSeq: 4 }
  const first = sessionOf({ count: 6, tokens: 500 })
  const { state, summarize } = summarizer(`## t-1 one\n${'L'.repeat(9000)}`)
  const records = []
  const outcome = await foldUnit(depsOf(summarize, records), first, { session: first }, unit, { owner: 'current-turn', force: true, truncateOnly: new Set(['t-1']) }, {})
  assert.equal(state.calls, 0)
  assert.deepEqual([outcome.folded, outcome.truncated], [['t-1'], ['t-1']])
  assert.equal(records[0].unit.truncated, true)
  // The same list without the force leaves the unit out.
  const second = sessionOf({ count: 6, tokens: 500 })
  await assert.rejects(foldUnit(depsOf(summarize, records), second, { session: second }, unit, { owner: 'current-turn', truncateOnly: new Set(['t-1']) }, {}), (error) => error.code === 'NOT_SMALLER')
  assert.equal(state.calls, 0)
  // A unit smaller than the note cannot be cut below itself: the checkpoint would not be smaller.
  const tiny = sessionOf({ count: 6, tokens: 5 })
  await assert.rejects(foldUnit(depsOf(summarize, records), tiny, { session: tiny }, unit, { owner: 'current-turn', force: true }, {}), (error) => error.code === 'NOT_SMALLER')
  assert.equal(state.calls, 1)
  assert.equal(records.length, 1)
})

test('in a forced batch the units a summary shrinks fold as usual next to the truncated ones: one transaction, one record', async () => {
  const session = sessionOf({ count: 8, tokens: 500 })
  const units = [
    { id: 't-1', kind: 'task', taskId: 't-1', title: 'one', fromSeq: 2, toSeq: 3 },
    { id: 'forced-4', kind: 'forced-span', taskId: 't-1', title: 'one', fromSeq: 4, toSeq: 6 },
  ]
  const { summarize } = summarizer(`## t-1 one\nRead one file.\n\n## forced-4 one\n${'L'.repeat(4000)}`)
  const records = []
  const outcome = await foldUnit(depsOf(summarize, records), session, { session }, units, { owner: 'current-turn', force: true }, {})
  assert.deepEqual([outcome.folded, outcome.truncated, outcome.excluded], [['t-1', 'forced-4'], ['forced-4'], []])
  assert.equal(records.length, 1)
  assert.equal(session.snapshotEvents().filter((event) => event.type === 'compaction/start').length, 1)
  assert.deepEqual(records[0].units.map((entry) => [entry.id, entry.by, entry.truncated === true]), [['t-1', 'engine', false], ['forced-4', 'engine', true]])
  assert.ok(records[0].units[0].summary.endsWith('Read one file.'))
  assert.equal(records[0].unit.id, 't-1')
  assert.deepEqual(records[0].span, { fromSeq: 2, toSeq: 6 })
  assert.deepEqual(session.surface.nodes, [1, outcome.result.checkpointSeq, 7, 8])
})

test('a forced fold whose summary request fails keeps the first part of the units; any other fold reports the failure', async () => {
  const unit = { id: 't-1', kind: 'task', taskId: 't-1', title: 'one', fromSeq: 2, toSeq: 4 }
  const failing = async () => { throw new Error('provider down') }
  const records = []
  const session = sessionOf({ count: 6, tokens: 500 })
  const outcome = await foldUnit(depsOf(failing, records), session, { session }, unit, { owner: 'current-turn', force: true }, {})
  assert.deepEqual([outcome.folded, outcome.truncated], [['t-1'], ['t-1']])
  assert.equal(records[0].unit.truncated, true)
  // Without the force the failure is the caller's to see, and an aborted fold is never papered over.
  const other = sessionOf({ count: 6, tokens: 500 })
  await assert.rejects(foldUnit(depsOf(failing, records), other, { session: other }, unit, { owner: 'current-turn' }, {}), /provider down/)
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(foldUnit(depsOf(failing, records), sessionOf({ count: 6, tokens: 500 }), {}, unit, { owner: 'current-turn', force: true, signal: controller.signal }, {}), (error) => error.name === 'AbortError' || /provider down/.test(error.message))
})

const callMessage = (block) => ({ seq: 10, type: 'assistant/message', data: { message: { id: 'a1', role: 'assistant', content: [{ type: 'text', text: 'folding' }, block] } } })
const release = (data) => ({ type: 'plugin:taskline/release', data })

function contextOf(message, nodes = [10]) {
  const events = []
  events[10] = { seq: 10, type: 'assistant/message', data: { message } }
  return { nodes, baseSeq: 0, events, messages: new Map() }
}

test('a released summary is gone from the compress call, and nothing else changes', () => {
  const arguments_ = JSON.stringify({ units: [{ unitId: 't-1', summary: 'S one' }, { unitId: 't-2', summary: 'S two' }] })
  const message = callMessage({ type: 'tool-call', id: 'c1', name: 'compress', arguments: arguments_ }).data.message
  const context = contextOf(message)
  const projected = projectRelease(release({ callSeq: 10, callId: 'c1', units: ['t-1'] }), context)
  assert.equal(projected.size, 1)
  const block = projected.get(10).content[1]
  assert.deepEqual([block.type, block.id, block.name], ['tool-call', 'c1', 'compress'])
  // The applied summary is replaced by a marker sentence, not deleted: the field stays a
  // non-empty string so a replay never looks like a call that forgot its summary.
  // The record names the units whose summaries went into the checkpoint; each of them
  // keeps a marker sentence in place of the summary (never an empty field).
  assert.deepEqual(JSON.parse(block.arguments), { units: [{ unitId: 't-1', summary: RELEASED_SUMMARY }, { unitId: 't-2', summary: 'S two' }] })
  assert.equal(projected.get(10).content[0].text, 'folding')
  // The log's own message is not touched.
  assert.equal(message.content[1].arguments, arguments_)
  assert.equal(context.messages.size, 0)
  // A second record chains on the projected message; releasing again changes nothing.
  context.messages.set(10, projected.get(10))
  const both = projectRelease(release({ callSeq: 10, callId: 'c1', units: ['t-2'] }), context)
  assert.deepEqual(JSON.parse(both.get(10).content[1].arguments).units, [{ unitId: 't-1', summary: RELEASED_SUMMARY }, { unitId: 't-2', summary: RELEASED_SUMMARY }])
  context.messages.set(10, both.get(10))
  assert.equal(projectRelease(release({ callSeq: 10, callId: 'c1', units: ['t-1', 't-2'] }), context).size, 0)
  // The parsed-input shape is kept as it was written.
  const parsed = callMessage({ type: 'tool_use', callId: 'c1', name: 'compress', input: { units: [{ unitId: 't-1', summary: 'S one' }] } }).data.message
  const shaped = projectRelease(release({ callSeq: 10, callId: 'c1', units: ['t-1'] }), contextOf(parsed))
  // The parsed-input shape is kept too, and the field becomes the marker rather than
  // disappearing (a missing field breaks the schema on replay).
  assert.equal(shaped.get(10).content[1].input.units[0].summary, RELEASED_SUMMARY)
  assert.equal(parsed.content[1].input.units[0].summary, 'S one')
})

test('a summary is the released marker by its opening bracket, whatever a model made of the rest', () => {
  assert.equal(isReleased('[folded: not a summary — write a new one for each unit you fold]'), true)
  assert.equal(isReleased(' [folded] '), true)
  assert.equal(isReleased('[folded: copied with a typo]'), true)
  // The current instruction marker and the pre-#106 status sentence are both
  // markers: logs written before a marker change still replay with the old one.
  assert.equal(isReleased(RELEASED_SUMMARY), true)
  assert.equal(isReleased('摘要已应用到压缩上下文'), true)
  assert.equal(isReleased(' 摘要已应用到检查点，正式调用请不要复制此消息。 '), true)
  // A real summary that mentions folding is a summary.
  assert.equal(isReleased('## t-1\n\nRequest:\n- folded t-1 earlier'), false)
  assert.equal(isReleased(undefined), false)
})

test('a release record that names nothing on the surface changes nothing', () => {
  const message = callMessage({ type: 'tool-call', id: 'c1', name: 'compress', arguments: '{"units":[]}' }).data.message
  const good = { callSeq: 10, callId: 'c1', units: ['t-1'] }
  assert.equal(projectRelease(release({ ...good, callSeq: 11 }), contextOf(message)).size, 0)
  assert.equal(projectRelease(release({ ...good, callSeq: -1 }), contextOf(message)).size, 0)
  assert.equal(projectRelease(release({ ...good, callId: 'c2' }), contextOf(message)).size, 0)
  assert.equal(projectRelease(release({ ...good, units: 't-1' }), contextOf(message)).size, 0)
  assert.equal(projectRelease(release({ ...good, units: [7] }), contextOf(message)).size, 0)
  assert.equal(projectRelease(release([good]), contextOf(message)).size, 0)
  assert.equal(projectRelease(release(null), contextOf(message)).size, 0)
  assert.equal(projectRelease({}, contextOf(message)).size, 0)
  // A user message, or a call whose arguments are not JSON.
  const user = { seq: 10, type: 'user/message', data: { role: 'user', content: [] } }
  assert.equal(projectRelease(release(good), { nodes: [10], baseSeq: 0, events: [user], messages: new Map() }).size, 0)
  assert.equal(projectRelease(release(good), contextOf(callMessage({ type: 'tool-call', id: 'c1', name: 'compress', arguments: '{not json' }).data.message)).size, 0)
  assert.equal(projectRelease(release(good), contextOf(callMessage({ type: 'tool-call', id: 'c1', name: 'task_read', arguments: '{"units":[]}' }).data.message)).size, 0)
})

test('callMessageOf finds the assistant message that carries a call, in either block shape', () => {
  const events = [
    { seq: 8, type: 'assistant/message', data: { message: { content: [{ type: 'tool-call', id: 'c0', name: 'read' }] } } },
    { seq: 9, type: 'tool/result', data: { message: { toolCallId: 'c0' } } },
    callMessage({ type: 'tool_use', callId: 'c1', name: 'compress', input: {} }),
  ]
  assert.equal(callMessageOf(events, 'c1'), 10)
  assert.equal(callMessageOf(events, 'c0'), 8)
  assert.equal(callMessageOf(events, 'c9'), null)
  assert.equal(callMessageOf([], 'c1'), null)
})

const MARKER = '\n[... tool result middle pruned ...]\n'

test('pruneToolResults cuts large results of ended turns outside the protected zone, newest first, and records each cut', () => {
  const events = new Map()
  let seq = 0
  const log = (type, data, extra = {}) => {
    const event = { seq, type, data, ...extra }
    events.set(seq, event)
    seq += 1
    return event
  }
  const result = (text) => ({ type: 'tool/result', data: { message: { role: 'tool', toolCallId: 'c', content: [{ type: 'text', text }] } } })
  log('system/message', { role: 'system', content: [] })
  const texts = [null, 'a'.repeat(20000), 'b'.repeat(3000), 'c'.repeat(9000), 'd'.repeat(20000)]
  const nodes = []
  for (let index = 1; index <= 4; index += 1) nodes.push(log('tool/result', result(texts[index]).data).seq)
  const session = {
    get seq() {
      return seq
    },
    eventAt: (wanted) => events.get(wanted),
    append: log,
  }
  const pruner = {
    pruneContent: (content) => {
      const text = content.map((block) => block.text).join('')
      return text.length <= 8192 ? null : [{ type: 'text', text: `${text.slice(0, 4096)}${MARKER}${text.slice(-1024)}` }]
    },
    measureContent: (content) => content.map((block) => block.text).join('').length,
  }
  const meter = { estimateMessage: (message) => estimateTokens(message.content.map((block) => block.text ?? '').join('\n')) }
  const records = []
  const base = {
    session,
    pruner,
    meter,
    nodes: [0, ...nodes],
    // Turn 1 holds the first two results, turn 2 the third, turn 3 the last.
    turns: [null, 1, 1, 2, 3],
    priceOf: () => 9000,
    taskAt: [null, 't-1', 't-1', 't-2', 't-2'],
    toolOf: (wanted) => (wanted === 3 ? null : 'read'),
    record: (_session, event) => records.push(event),
  }
  const reset = () => {
    events.clear()
    seq = 0
    log('system/message', { role: 'system', content: [] })
    for (let index = 1; index <= 4; index += 1) log('tool/result', result(texts[index]).data)
  }
  // With turn 3 open, the last closed turn (turn 2) stays whole: only turn 1's
  // large result is cut, and the 3000-character one is under the pruner's rule.
  const pruned = pruneToolResults({ ...base, openTurn: 3 })
  assert.deepEqual(pruned.map((entry) => [entry.seq, entry.taskId, entry.tool, entry.before, entry.after]), [
    [1, 't-1', 'read', 20000, 4096 + MARKER.length + 1024],
  ])
  const appended = [...events.values()].slice(5)
  assert.deepEqual(appended.map((event) => event.type), ['compaction/prune', 'tool/result'])
  assert.deepEqual(appended[0].data, { shadowedRange: { start: 1, end: 1 }, shadowedSeqs: [1], shadowedTokenCount: meter.estimateMessage(result(texts[1]).data.message) })
  assert.deepEqual([appended[1].surfaceOp, appended[1].sourceEventSeqs], [{ op: 'replace', startSeq: 1, endSeq: 1 }, [1]])
  assert.ok(appended[1].data.message.content[0].text.endsWith(`${MARKER}${'a'.repeat(1024)}`))
  assert.match(appended[1].data.message.content[1].text, /pruned-1/)
  assert.deepEqual([records[0].op, records[0].seq, records[0].taskId, records[0].tool, records[0].before, records[0].after], ['prune', 1, 't-1', 'read', 20000, 4096 + MARKER.length + 1024])
  assert.equal(records[0].atSeq, appended[1].seq + 1)
  // Between turns the newest turn is the last closed one and stays whole; the
  // rest is cut (reported oldest first), and each cut re-bills the tail behind it.
  reset()
  const idle = pruneToolResults({ ...base, nodes: [0, ...nodes], openTurn: null, record: () => { } })
  assert.deepEqual(idle.map((entry) => [entry.seq, entry.tool]), [[1, 'read'], [3, null]])
  // A task still open keeps its results whole: they are the model's to fold.
  reset()
  const open = pruneToolResults({ ...base, openTurn: null, isOpenOf: (taskId) => taskId === 't-1', record: () => { } })
  assert.deepEqual(open.map((entry) => entry.seq), [3])
  // The fold plan's protected window reaches further back than the last turn
  // starts: everything from its first position stays whole.
  reset()
  const windowed = pruneToolResults({ ...base, turns: [null, 1, 1, 2, 2], openTurn: null, protectedFrom: 2, record: () => { } })
  assert.deepEqual(windowed.map((entry) => entry.seq), [1])
  // A higher floor leaves every result but the first alone.
  reset()
  const floor = pruneToolResults({ ...base, openTurn: null, priceOf: (wanted) => (wanted === 1 ? 9000 : 1000), minTokens: 4000, record: () => { } })
  assert.deepEqual(floor.map((entry) => entry.seq), [1])
  // The hard line's pass cuts everything, the open turn's and an open task's too.
  reset()
  const all = pruneToolResults({ ...base, openTurn: null, protectedFrom: 0, isOpenOf: undefined, minTokens: 0, keepLastTurn: false, priceOf: () => 9000, record: () => { } })
  assert.deepEqual(all.map((entry) => entry.seq), [1, 3, 4])
})

test('a checkpoint a truncated section wrote is known, and is never a unit on its own again', () => {
  const checkpoint = (text) => ({ type: 'user/message', data: { source: { kind: 'compact-checkpoint' }, content: [{ type: 'text', text: '<compacted-summary>' }, { type: 'text', text }, { type: 'text', text: '</compacted-summary>' }] } })
  assert.equal(isTruncatedCheckpoint(checkpoint(`## t-1 one\n\n[seq 2 · user]\n\n${TRUNCATED_NOTE}`)), true)
  assert.equal(isTruncatedCheckpoint(checkpoint('## t-1 one\n\n用户要求 —— 无。')), false)
  assert.equal(isTruncatedCheckpoint({ type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: TRUNCATED_NOTE }] } }), false)
  assert.equal(isTruncatedCheckpoint(undefined), false)
})

test('a whole-unit recall comes in pages of about the limit, each continuing where the last ended', () => {
  // Six passages of 1000 tokens each.
  const picked = [1, 2, 3, 4, 5, 6].map((seq) => ({ seq, role: 'user', text: String(seq).repeat(3000) }))
  const first = pagePassages(picked, 0, 2500)
  // Two whole passages and the first half of the third; the next page starts inside it.
  assert.deepEqual(first.page.map((entry) => [entry.seq, entry.text.length]), [[1, 3000], [2, 3000], [3, 1500]])
  assert.equal(first.nextOffset, 2500)
  const second = pagePassages(picked, first.nextOffset, 2500)
  // The rest of the third, the fourth and the fifth whole; the sixth waits.
  assert.deepEqual(second.page.map((entry) => [entry.seq, entry.text.length]), [[3, 1500], [4, 3000], [5, 3000]])
  assert.equal(second.nextOffset, 5000)
  const third = pagePassages(picked, second.nextOffset, 2500)
  assert.deepEqual(third.page.map((entry) => entry.seq), [6])
  assert.equal(third.nextOffset, null)
  // Read together, the pages give every passage back whole and in order.
  const joined = new Map()
  for (const page of [first.page, second.page, third.page]) for (const entry of page) joined.set(entry.seq, (joined.get(entry.seq) ?? '') + entry.text)
  assert.deepEqual([...joined.values()], picked.map((entry) => entry.text))
  // Past the end: an empty page, nothing more to read.
  assert.deepEqual(pagePassages(picked, 6000, 2500), { page: [], nextOffset: null })
  // An offset that lands on a passage boundary starts with the next passage.
  assert.equal(pagePassages(picked, 3000, 1000).page[0].seq, 4)
})
