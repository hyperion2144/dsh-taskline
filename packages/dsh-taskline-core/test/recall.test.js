import test from 'node:test'
import assert from 'node:assert/strict'

import { estimateTokens, searchUnits, selectSnippets, spanMessages } from '../src/recall/index.js'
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
  assert.deepEqual(tasklineWire([{ op: 'compact', backend: 'bili', outcome: 'ok' }]), { openRootId: null, tasks: [], folds: [], recalls: [], nudges: [], issues: [], error: null })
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
})
