import test from 'node:test'
import assert from 'node:assert/strict'

import { estimateTokens, originalText, searchUnits, selectSnippets, spanMessages, spanPositions, surfaceText } from '../src/recall/index.js'
import { tasklineWire } from '../src/projection/index.js'

test('snippets are ranked by hits, cut to length, and capped', () => {
  const messages = [
    { seq: 1, role: 'user', text: 'first paragraph about caching\n\nsecond one' },
    { seq: 2, role: 'assistant', text: 'cache cache cache\n\nnothing here' },
    { seq: 3, role: 'tool', text: 'unrelated' },
  ]
  const picked = selectSnippets(messages, 'cach', { maxSnippets: 5 })
  assert.deepEqual(picked.map((snippet) => snippet.seq), [2, 1])
  assert.equal(selectSnippets(messages, '   ').length, 0)
  const long = [{ seq: 9, role: 'tool', text: `${'filler '.repeat(200)}needle ${'tail '.repeat(200)}` }]
  const cut = selectSnippets(long, 'needle', { maxChars: 120 })
  assert.equal(cut.length, 1)
  assert.ok(cut[0].text.length <= 130)
  assert.ok(cut[0].text.includes('needle'))
})

const event = (seq, type, message) => ({ seq, type, data: message })

test('the corpus holds tool-call arguments and human text, not the rows the harness injects', () => {
  const session = {
    snapshotEvents: () => [
      event(1, 'user/message', { role: 'user', content: 'reset the branch', source: { kind: 'user' } }),
      event(2, 'assistant/message', { role: 'assistant', content: [{ type: 'text', text: 'running it' }, { type: 'tool-call', name: 'bash', arguments: { command: 'git reset --hard origin/main' } }] }),
      event(3, 'tool/result', { role: 'tool', content: 'HEAD is now at 0a7714e' }),
      event(4, 'user/message', { role: 'user', content: 'Taskline: no tasks', source: { kind: 'taskline', form: 'snapshot' } }),
      event(5, 'user/message', { role: 'user', content: 'time', source: { kind: 'time-context' } }),
    event(6, 'assistant/message', { role: 'assistant', content: [{ type: 'tool-call', id: 'c1', name: 'task_read', arguments: {} }] }),
    event(7, 'tool/result', { role: 'tool', toolCallId: 'c1', content: '{"openRootId":"t-1"}' }),
    ]
  }
  // One entry per content block: the assistant's text, then its tool call.
  const messages = spanMessages(session, 1, 5)
  assert.deepEqual(messages.map((message) => [message.seq, message.origin]), [[1, 'user'], [2, 'text'], [2, 'call'], [3, 'result']])
  assert.match(messages[2].text, /bash {"command":"git reset --hard origin\/main"}/)
  assert.equal(selectSnippets(messages, '--hard').length, 1)
  assert.equal(selectSnippets(messages, 'taskline').length, 0)
})

test('an identical passage answers once and most hits rank first', () => {
  const messages = [
    { seq: 1, role: 'user', text: '- t-20: 规划任务 C' },
    { seq: 2, role: 'user', text: '- t-20: 规划任务 C' },
    { seq: 3, role: 'assistant', text: 'the analysis mentions t-20 here, and t-20 again, and once more t-20' },
    { seq: 4, role: 'user', text: 'unrelated' },
  ]
  assert.deepEqual(selectSnippets(messages, 't-20').map((snippet) => snippet.seq), [3, 1])
})

test('passages matching more distinct terms rank first, and prose outranks tool output', () => {
  const messages = [
    { seq: 1, role: 'tool', origin: 'result', text: 'update update update' },
    { seq: 2, role: 'assistant', origin: 'text', text: 'forced update landed' },
    { seq: 3, role: 'assistant', origin: 'call', text: 'bash {"command":"git fetch --forced update"}' },
  ]
  // 'forced update': both terms beat many hits of one; a tool result loses to prose with the same terms.
  assert.deepEqual(selectSnippets(messages, 'forced update').map((snippet) => snippet.seq), [2, 3, 1])
})

test('a search locates the folded units a query lives in, appending nothing', () => {
  const session = {
    snapshotEvents: () => [
      event(1, 'user/message', { role: 'user', content: 'the hash is 0a7714e', source: { kind: 'user' } }),
      event(5, 'user/message', { role: 'user', content: 'the hash is deadbee', source: { kind: 'user' } }),
    ]
  }
  const records = [{ unitId: 't-1', title: 'one', fromSeq: 1, toSeq: 2 }, { unitId: 't-2', title: 'two', fromSeq: 4, toSeq: 6 }, { unitId: 't-3', title: 'three', fromSeq: 1, toSeq: 6 }]
  const found = searchUnits(records, session, '0a7714e')
  assert.deepEqual(found.units.map((unit) => unit.unitId), ['t-1', 't-3'])
  assert.equal(found.units[0].passages[0].seq, 1)
  assert.equal(found.omitted, 0)
  assert.equal(searchUnits(records.slice(0, 1), session, 'nothing-matches').units.length, 0)
  assert.equal(searchUnits(records, session, 'hash', { maxUnits: 1 }).omitted, 2)
  // Units rank by the distinct terms they match, not by age, and `offset` pages through them.
  const paged = searchUnits(records, session, 'hash', { maxUnits: 1 })
  // t-3 holds both hits, so it outranks the two single-hit units; those keep log order.
  assert.deepEqual([paged.total, paged.units.length, paged.omitted, paged.units[0].unitId], [3, 1, 2, 't-3'])
  assert.equal(searchUnits(records, session, 'hash', { maxUnits: 1, offset: 1 }).units[0].unitId, 't-1')
  assert.equal(searchUnits(records, session, 'hash', { maxUnits: 2, offset: 1 }).omitted, 0)
})

test('token estimate counts CJK characters whole', () => {
  assert.equal(estimateTokens('abcdef'), 2)
  assert.equal(estimateTokens('中文'), 2)
})

test('the wire view translates v0.1 records and surfaces rejected records as issues, not errors', () => {
  // A lone v0.1 close for an unknown task is dropped (no v0.2 counterpart to act on).
  assert.deepEqual(tasklineWire([{ op: 'compact', backend: 'bili', outcome: 'ok' }]), { openRootId: null, tasks: [], folds: [], recalls: [], nudges: [], prunes: [], ccrs: [], requests: [], issues: [], error: null })
  const broken = tasklineWire([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'a', start: { atSeq: 1, anchorSeq: 1 } } }, { op: 'patch', id: 't-9', atSeq: 2, changes: { title: 'x' } }])
  assert.equal(broken.error, null)
  assert.match(broken.issues[0].message, /unknown task/)
  assert.equal(broken.tasks.length, 1)
  const ok = tasklineWire([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'a', start: { atSeq: 1, anchorSeq: 1 } } }])
  assert.equal(ok.tasks[0].status, 'active')
  assert.equal(ok.openRootId, 't-1')
})

test('turn layout and event lookup come from the loaded snapshot, not per-seq eventAt', async () => {
  const { eventAt, turnLayout } = await import('../src/attribution/index.js')
  const events = [
    { seq: 1, type: 'system/message', data: {} },
    { seq: 4, type: 'turn/start', data: { turn: 1 } },
    { seq: 7, type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [] } },
    { seq: 9, type: 'assistant/message', data: { message: { role: 'assistant', content: [] } } },
    { seq: 12, type: 'turn/end', data: { turn: 1 } },
    { seq: 14, type: 'turn/start', data: { turn: 2 } },
  ]
  // A replayed session: eventAt answers undefined for segments it has not loaded.
  const session = { seq: 15, surface: { nodes: [1, 7, 9] }, snapshotEvents: () => events, eventAt: () => undefined }
  assert.deepEqual(turnLayout(session), { turns: [null, 1, 1], openTurn: 2 })
  assert.equal(eventAt(session, 7)?.type, 'user/message')
  assert.equal(eventAt(session, 99), undefined)
  // Behind a fold the harness re-emits the system message as a replacement: the
  // surface then starts with a node younger than the rest, and the older nodes
  // still belong to their turns.
  const regenerated = [
    { seq: 1, type: 'system/message', data: {}, surfaceOp: 'append' },
    { seq: 4, type: 'turn/start', data: { turn: 1 } },
    { seq: 7, type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [] } },
    { seq: 9, type: 'assistant/message', data: { message: { role: 'assistant', content: [] } } },
    { seq: 12, type: 'turn/end', data: { turn: 1 } },
    { seq: 14, type: 'turn/start', data: { turn: 2 } },
    { seq: 16, type: 'system/message', data: {}, surfaceOp: { op: 'replace', startSeq: 1, endSeq: 1 } },
  ]
  assert.deepEqual(turnLayout({ seq: 17, surface: { nodes: [16, 7, 9] }, snapshotEvents: () => regenerated, eventAt: () => undefined }), { turns: [2, 1, 1], openTurn: 2 })
  // A turn's opening message is logged before its turn/start: it belongs to the
  // turn it opened, so at a turn's first step the open turn is where the user
  // wrote, not nowhere.
  const opening = [
    { seq: 1, type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [] } },
    { seq: 2, type: 'turn/start', data: { turn: 1 } },
    { seq: 3, type: 'assistant/message', data: { message: { role: 'assistant', content: [] } } },
    { seq: 4, type: 'turn/end', data: { turn: 1 } },
    { seq: 5, type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [] } },
    { seq: 6, type: 'turn/start', data: { turn: 2 } },
  ]
  assert.deepEqual(turnLayout({ seq: 6, surface: { nodes: [1, 3, 5] }, snapshotEvents: () => opening, eventAt: () => undefined }), { turns: [1, 1, 2], openTurn: 2 })
})

test('a node that replaced a span carries the turn of what it replaced, not the turn it was written in', async () => {
  const { turnLayout } = await import('../src/attribution/index.js')
  // Turn 2 folds turn 1's span in the middle of the surface. By log order the
  // checkpoint is turn 2's first entry; on the surface it stands for turn 1's
  // content, and the open turn starts at turn 2's opening message (benchmark r44:
  // the checkpoint in the middle made the open turn look 45k tokens long, the
  // protected window fell back to the last eight nodes, and the units a compress
  // call was folding were renamed under it).
  const folded = [
    { seq: 1, type: 'system/message', data: {}, surfaceOp: 'append' },
    { seq: 2, type: 'turn/start', data: { turn: 1 } },
    { seq: 3, type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [] }, surfaceOp: 'append' },
    { seq: 4, type: 'assistant/message', data: { message: { role: 'assistant', content: [] } }, surfaceOp: 'append' },
    { seq: 5, type: 'tool/result', data: { message: { role: 'tool', content: [] } }, surfaceOp: 'append' },
    { seq: 6, type: 'turn/end', data: { turn: 1 } },
    { seq: 7, type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [] }, surfaceOp: 'append' },
    { seq: 8, type: 'turn/start', data: { turn: 2 } },
    { seq: 9, type: 'assistant/message', data: { message: { role: 'assistant', content: [] } }, surfaceOp: 'append' },
    { seq: 10, type: 'compaction/start', data: { turn: 2 } },
    { seq: 11, type: 'compaction/summary', data: {} },
    { seq: 12, type: 'user/message', data: { role: 'user', source: { kind: 'compact-checkpoint' }, content: [] }, surfaceOp: { op: 'replace', startSeq: 3, endSeq: 5 }, sourceEventSeqs: [10, 11, 3, 4, 5] },
    { seq: 13, type: 'compaction/end', data: { turn: 2 } },
  ]
  const layout = turnLayout({ seq: 13, surface: { nodes: [1, 12, 7, 9] }, snapshotEvents: () => folded, eventAt: () => undefined })
  assert.deepEqual(layout, { turns: [null, 1, 2, 2], openTurn: 2 })
  assert.equal(layout.turns.indexOf(layout.openTurn), 2)
  // A fold that spans two turns carries the newer one: the content it stands for ends there
  // (the turn-2 opening message it replaced is claimed by turn 2 like any opening message).
  const across = folded.map((event) => (event.seq === 12 ? { ...event, surfaceOp: { op: 'replace', startSeq: 3, endSeq: 7 }, sourceEventSeqs: [10, 11, 3, 4, 5, 7] } : event))
  assert.deepEqual(turnLayout({ seq: 13, surface: { nodes: [1, 12, 9] }, snapshotEvents: () => across, eventAt: () => undefined }).turns, [null, 2, 2])
  // The harness's own re-emitted system row (sources: the row it replaces) keeps that row's place in time.
  const regenerated = [
    { seq: 1, type: 'system/message', data: {}, surfaceOp: 'append' },
    { seq: 2, type: 'turn/start', data: { turn: 1 } },
    { seq: 3, type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [] }, surfaceOp: 'append' },
    { seq: 4, type: 'turn/end', data: { turn: 1 } },
    { seq: 5, type: 'turn/start', data: { turn: 2 } },
    { seq: 6, type: 'assistant/message', data: { message: { role: 'assistant', content: [] } }, surfaceOp: 'append' },
    { seq: 7, type: 'system/message', data: {}, surfaceOp: { op: 'replace', startSeq: 1, endSeq: 1 }, sourceEventSeqs: [1] },
  ]
  assert.deepEqual(turnLayout({ seq: 7, surface: { nodes: [7, 3, 6] }, snapshotEvents: () => regenerated, eventAt: () => undefined }), { turns: [null, 1, 2], openTurn: 2 })
})

test('a turn is opening until the model has answered in it', async () => {
  const { turnOpening } = await import('../src/attribution/index.js')
  const row = (seq, type) => ({ seq, type, data: type === 'turn/start' || type === 'turn/end' ? { turn: 1 } : {} })
  const user = (seq) => ({ seq, type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [] } })
  const of = (events, nodes) => ({ seq: 30, surface: { nodes }, snapshotEvents: () => events, eventAt: (seq) => events.find((event) => event.seq === seq) })
  // The user's message predates the turn's start: the turn opens with nothing answered.
  assert.equal(turnOpening(of([user(1), row(2, 'turn/start')], [1])), true)
  // A nudge the engine appended inside the turn is not an answer either.
  assert.equal(turnOpening(of([user(1), row(2, 'turn/start'), user(3)], [1, 3])), true)
  // Behind a fold the harness re-emits the system message inside the open turn.
  assert.equal(turnOpening(of([user(1), row(2, 'turn/start'), row(3, 'system/message')], [3, 1])), true)
  assert.equal(turnOpening(of([user(1), row(2, 'turn/start'), row(3, 'assistant/message')], [1, 3])), false)
  assert.equal(turnOpening(of([user(1), row(2, 'turn/start'), row(3, 'tool/result')], [1, 3])), false)
  // No open turn.
  assert.equal(turnOpening(of([user(1), row(2, 'turn/start'), row(3, 'turn/end')], [1])), false)
})

test('what an earlier recall returned is not searched again (#58)', () => {
  const session = {
    snapshotEvents: () => [
      { seq: 1, type: 'tool/call', data: { callId: 'c1', name: 'recall', arguments: { unitId: 't-1' } } },
      { seq: 2, type: 'tool/result', data: { message: { role: 'tool', toolCallId: 'c1', content: [{ type: 'text', text: 'handover went fine' }] } } },
      { seq: 3, type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'the handover went fine too, in the original' }] } },
    ],
  }
  const messages = spanMessages(session, 1, 3)
  // The recalled text (seq 2) is dropped from the corpus; the call itself and the
  // original message stay.
  assert.deepEqual(messages.map((message) => message.seq), [1, 3])
  assert.ok(messages[1].text.includes('the original'))
  assert.ok(!messages.some((message) => message.text === 'handover went fine'))
})

test('a range is read by surface position: seqs do not ascend along the surface', () => {
  const append = (seq, text, type = 'user/message') => ({ seq, type, surfaceOp: 'append', data: { role: type.split('/')[0], source: { kind: 'user' }, content: text } })
  // A model switch inserts a fresh system row in the middle of history: seq 9
  // sits between 2 and 3 on the surface. A fold of the first unit replaces 1–2.
  const session = {
    snapshotEvents: () => [
      append(1, 'first unit'),
      append(2, 'first unit, last node'),
      append(9, 'you are an agent', 'system/message'),
      append(3, 'second unit'),
      append(4, 'second unit, last node'),
      { seq: 5, type: 'user/message', surfaceOp: { op: 'replace', startSeq: 1, endSeq: 2 }, sourceEventSeqs: [1, 2], data: { role: 'user', source: { kind: 'compact-checkpoint' }, content: 'summary of the first unit' } },
    ],
  }
  // History: 5, 1, 2, 9, 3, 4. A unit's nodes are the ones between its two ends there.
  assert.deepEqual(spanMessages(session, 1, 2).map((message) => message.seq), [1, 2])
  assert.deepEqual(spanMessages(session, 3, 4).map((message) => message.seq), [3, 4])
  // The unit that holds the inserted row: its range is 9 through 3, in surface order.
  assert.deepEqual(spanMessages(session, 9, 3).map((message) => message.seq), [9, 3])
  assert.deepEqual(spanPositions(session, 9, 3), { start: 3, end: 4 })
  assert.deepEqual(spanPositions(session, 1, 2), { start: 1, end: 2 })
  assert.equal(spanPositions(session, 1, 77), null)
  // A numeric interval 3..9 would answer with node 4, which belongs to another unit.
  const found = searchUnits([{ unitId: 't-2', title: 'two', fromSeq: 9, toSeq: 3 }], session, 'last node')
  assert.equal(found.units.length, 0)
  // Without surface operations there is no history: the numeric interval stands in.
  const plain = { snapshotEvents: () => [event(1, 'user/message', { role: 'user', content: 'a' }), event(3, 'user/message', { role: 'user', content: 'b' })] }
  assert.deepEqual(spanMessages(plain, 1, 3).map((message) => message.seq), [1, 3])
  assert.equal(spanPositions(plain, 1, 3), null)
})

test('the original text of a range is what recall returns for it', () => {
  const session = {
    snapshotEvents: () => [
      event(1, 'user/message', { role: 'user', content: 'the question', source: { kind: 'user' } }),
      event(2, 'assistant/message', { role: 'assistant', content: [{ type: 'text', text: 'the answer' }] }),
      event(3, 'user/message', { role: 'user', content: 'injected state', source: { kind: 'taskline' } }),
    ],
  }
  assert.equal(originalText(session, 1, 3), '[seq 1 · user]\nthe question\n\n[seq 2 · assistant]\nthe answer')
})

test('the surface text of a range is what a replacement swaps out: the checkpoints themselves, not the originals behind them', () => {
  const row = (seq, text) => ({ seq, type: 'user/message', data: { role: 'user', content: [{ type: 'text', text }], source: { kind: 'user' } }, surfaceOp: 'append' })
  const checkpoint = (seq, startSeq, endSeq, text) => ({ seq, type: 'user/message', data: { role: 'user', content: [{ type: 'text', text }], source: { kind: 'compact-checkpoint' } }, surfaceOp: { op: 'replace', startSeq, endSeq }, sourceEventSeqs: [startSeq, endSeq] })
  const events = [row(1, 'first question'), row(2, 'first answer'), checkpoint(3, 1, 2, 'first summary'), row(4, 'second question'), row(5, 'second answer'), checkpoint(6, 4, 5, 'second summary')]
  const session = { surface: { nodes: [3, 6] }, snapshotEvents: () => events }
  assert.equal(surfaceText(session, 3, 6), '[seq 3 · user]\nfirst summary\n\n[seq 6 · user]\nsecond summary')
  // Recall reads the originals behind those checkpoints, not the summaries.
  assert.equal(originalText(session, 3, 6).includes('first question'), true)
  assert.equal(originalText(session, 3, 6).includes('first summary'), false)
})
