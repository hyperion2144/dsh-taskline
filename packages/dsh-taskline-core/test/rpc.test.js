import assert from 'node:assert/strict'
import test from 'node:test'

import { handleTasklineRpc } from '../src/host/rpc.js'

// The folds page was written against 0.2.0's wire contract: newest record
// first. 0.2.0 reversed its lists in the projection view; the 0.3.0 RPC reads
// buildTree directly (log order) and shipped that as-is, so the UI showed the
// oldest fold on top. These pin the contract at the RPC boundary.

const fold = (seq, unitId, taskId) => ({
  seq, type: 'plugin:taskline/event', ignorable: true,
  data: {
    op: 'fold', atSeq: seq, by: 'model',
    unit: { id: unitId, kind: 'task', taskId, fromSeq: 1, toSeq: 2, tokens: 10, afterTokens: 2, summary: `s-${unitId}` },
    tokens: 10, afterTokens: 2, summary: `s-${unitId}`,
  },
})
const recall = (seq, unitId) => ({
  seq, type: 'plugin:taskline/event', ignorable: true,
  data: { op: 'recall', atSeq: seq, unitId, query: 'q', chars: 5 },
})
const prune = (seq, taskId) => ({
  seq, type: 'plugin:taskline/event', ignorable: true,
  data: { op: 'prune', atSeq: seq, seq: seq - 1, taskId, tool: 'read', before: 100, after: 20 },
})

const sessionOf = (log, surfaceSeqs) => ({
  surface: { nodes: surfaceSeqs },
  get seq() { return log.length },
  eventAt: (seq) => log[seq],
  snapshotEvents: () => [...log],
})

function readOf(session) {
  const call = handleTasklineRpc({ scope: { sessions: { get: (id) => (id === 'session-s' ? session : undefined) } } })
  return call('read', { sessionId: 'session-s' }, undefined, { principal: { kind: 'owner' } })
}

test('the read wire is newest-first: folds, records, recalls and prunes', async () => {
  const log = [
    { seq: 0, type: 'system/message', data: { role: 'system', content: [] } },
    { seq: 1, type: 'user/message', data: { message: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'hi' }] } } },
    { seq: 2, type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] } } },
    fold(30, 't-1#1', 't-1'),
    recall(31, 't-1#1'),
    prune(32, 't-1'),
    fold(35, 't-1#2', 't-1'),
    recall(36, 't-1#2'),
    prune(37, 't-1'),
    fold(40, 't-1#3', 't-1'),
    recall(41, 't-1#3'),
    prune(42, 't-1'),
  ]
  const result = await readOf(sessionOf(log, [0, 1, 2]))
  assert.equal(result.ok, true)
  const value = result.value
  assert.deepEqual(value.records.map((r) => r.atSeq), [40, 35, 30], 'fold records newest first')
  assert.deepEqual(value.folds.map((f) => f.unitId), ['t-1#3', 't-1#2', 't-1#1'], 'flat fold rows follow the same order')
  assert.deepEqual(value.recalls.map((r) => r.atSeq), [41, 36, 31], 'recalls newest first')
  assert.deepEqual(value.prunes.map((p) => p.atSeq), [42, 37, 32], 'prunes newest first')
})

test('the wire is capped at the newest 200 records per list', async () => {
  const log = [
    { seq: 0, type: 'system/message', data: { role: 'system', content: [] } },
    { seq: 1, type: 'user/message', data: { message: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'hi' }] } } },
  ]
  for (let index = 0; index < 205; index += 1) {
    log.push(fold(100 + index, `t-1#${index}`, 't-1'))
    log.push(recall(400 + index, `t-1#${index}`))
    log.push(prune(800 + index, 't-1'))
  }
  const result = await readOf(sessionOf(log, [0, 1]))
  assert.equal(result.ok, true)
  const value = result.value
  assert.equal(value.records.length, 200)
  assert.equal(value.folds.length, 200)
  assert.equal(value.recalls.length, 200)
  assert.equal(value.prunes.length, 200)
  assert.equal(value.records[0].atSeq, 304, 'the newest record leads')
  assert.equal(value.records[199].atSeq, 105, 'the oldest kept record trails')
  assert.equal(value.recalls[0].atSeq, 604)
  assert.equal(value.prunes[0].atSeq, 1004)
})
