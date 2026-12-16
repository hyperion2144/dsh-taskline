import test from 'node:test'
import assert from 'node:assert/strict'

import { ABSORB_MARKER, absorbToolResults } from '../src/policy/absorb.js'

const result = (content) => ({ type: 'tool/result', data: { message: { role: 'tool', toolCallId: 'c', content } } })

function harness(contents) {
  const events = new Map()
  let seq = 0
  const log = (type, data, extra = {}) => {
    const event = { seq, type, data, ...extra }
    events.set(seq, event)
    seq += 1
    return event
  }
  log('system/message', { role: 'system', content: [] })
  const nodes = contents.map((content) => log('tool/result', result(content).data).seq)
  const session = {
    get seq() { return seq },
    eventAt: (wanted) => events.get(wanted),
    append: log,
  }
  const meter = { estimateMessage: (message) => 1000 }
  return { session, meter, nodes: [0, ...nodes], events }
}

const run = ({ session, meter, nodes }, overrides = {}) => absorbToolResults({
  session,
  meter,
  nodes,
  priceOf: (wanted) => (wanted === 1 ? 9000 : 500),
  toolOf: () => 'read',
  minTokens: 4000,
  ...overrides,
})

test('absorbToolResults prompts on large results the CCR pass did not handle', () => {
  const harness1 = harness([[{ type: 'text', text: 'a'.repeat(20000) }], [{ type: 'text', text: 'small' }]])
  const prompted = run(harness1)
  assert.deepEqual(prompted.map((entry) => entry.seq), [1])
  const appended = [...harness1.events.values()].slice(3)
  assert.deepEqual(appended.map((event) => event.type), ['compaction/prune', 'tool/result'])
  const content = appended[1].data.message.content
  assert.equal(content.length, 2)
  assert.match(content[1].text, /taskline absorb/)
  assert.match(content[1].text, /tool-1/)
})

test('the prompt is idempotent: a result already carrying the marker is left alone', () => {
  const marked = [{ type: 'text', text: 'a'.repeat(20000) }, { type: 'text', text: `x ${ABSORB_MARKER}` }]
  const harness1 = harness([marked])
  const prompted = run(harness1)
  assert.deepEqual(prompted, [])
  // Nothing appended beyond the seeded events.
  assert.equal(harness1.events.size, 2)
})

test('usage gating: contextPct 0.5 fires only when the ratio reaches it', () => {
  const harness1 = harness([[{ type: 'text', text: 'a'.repeat(20000) }]])
  assert.deepEqual(run(harness1, { contextPct: 0.5, usageRatio: 0.3 }), [])
  const harness2 = harness([[{ type: 'text', text: 'a'.repeat(20000) }]])
  assert.equal(run(harness2, { contextPct: 0.5, usageRatio: 0.6 }).length, 1)
})

test('results the CCR pass handled are never absorbed', () => {
  const harness1 = harness([[{ type: 'text', text: 'a'.repeat(20000) }]])
  assert.deepEqual(run(harness1, { handledSeqs: new Set([1]) }), [])
})

test('excluded tools are left alone', () => {
  const harness1 = harness([[{ type: 'text', text: 'a'.repeat(20000) }]])
  assert.deepEqual(run(harness1, { excludeTools: new Set(['read']) }), [])
})
