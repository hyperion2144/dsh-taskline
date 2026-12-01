import test from 'node:test'
import assert from 'node:assert/strict'

import { validateEvent } from 'dsh-taskline-core/model'
import { estimateTokens } from 'dsh-taskline-core/recall'

import { storeToolResults, toolTitle } from '../src/policy/ccr.js'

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
  const meter = { estimateMessage: (message) => estimateTokens(message.content.map((block) => block.text ?? '').join('\n')) }
  return { session, meter, nodes: [0, ...nodes], events }
}

test('storeToolResults stores every large pure-text result once, wherever it sits', () => {
  const { session, meter, nodes, events } = harness([
    [{ type: 'text', text: 'a'.repeat(20000) }],
    [{ type: 'text', text: 'small' }],
    [{ type: 'image', url: 'x' }],
    [{ type: 'text', text: 'c'.repeat(9000) }],
  ])
  const records = []
  const stored = storeToolResults({
    session,
    meter,
    nodes,
    priceOf: (wanted) => (wanted === 1 || wanted === 4 ? 9000 : 500),
    toolOf: (wanted) => (wanted === 4 ? 'bash' : 'read'),
    minTokens: 4000,
    excludeTools: new Set(['bash']),
    storedSeqs: new Set(),
    record: (_session, event) => { validateEvent(event); records.push(event) },
    headOf: (wanted, maxChars) => (wanted === 1 ? 'a'.repeat(300).slice(0, maxChars) : ''),
  })
  // 1 stored; 2 under the floor; 3 not pure text; 4 excluded by tool.
  assert.deepEqual(stored.map((entry) => entry.seq), [1])
  assert.equal(stored[0].tool, 'read')
  // The stock shadow pair, pointed at the stored result.
  const appended = [...events.values()].slice(5)
  assert.deepEqual(appended.map((event) => event.type), ['compaction/prune', 'tool/result'])
  assert.deepEqual(appended[0].data.shadowedSeqs, [1])
  assert.deepEqual([appended[1].surfaceOp, appended[1].sourceEventSeqs], [{ op: 'replace', startSeq: 1, endSeq: 1 }, [1]])
  const placeholder = appended[1].data.message.content[0].text
  assert.match(placeholder, /ccr-1/)
  assert.match(placeholder, /read/)
  assert.ok(placeholder.includes('a'.repeat(96)))
  assert.equal(records.length, 1)
  assert.deepEqual([records[0].op, records[0].seq, records[0].tool], ['ccr', 1, 'read'])
  // Replace-once: the caller passes every seq already stored (the engine reads
  // them from the tree), so the placeholder's bytes never change twice.
  const again = storeToolResults({
    session, meter, nodes,
    priceOf: (wanted) => (wanted === 1 || wanted === 4 ? 9000 : 500),
    toolOf: (wanted) => (wanted === 4 ? 'bash' : 'read'),
    minTokens: 4000,
    excludeTools: new Set(['bash']),
    storedSeqs: new Set([1]),
    record: () => { },
  })
  assert.deepEqual(again, [])
})

test('the pass runs newest first and leaves everything alone when nothing qualifies', () => {
  const { session, meter, nodes } = harness([
    [{ type: 'text', text: 'x'.repeat(9000) }],
    [{ type: 'text', text: 'y'.repeat(9000) }],
  ])
  const stored = storeToolResults({
    session, meter, nodes,
    priceOf: () => 9000,
    toolOf: () => null,
    minTokens: 4000,
    excludeTools: new Set(),
    storedSeqs: new Set(),
    record: () => { },
    headOf: () => 'head',
  })
  assert.deepEqual(stored.map((entry) => entry.seq), [1, 2])
  // The engine hands in the stored seqs it read from the tree: nothing qualifies again.
  const second = storeToolResults({
    session, meter, nodes,
    priceOf: () => 9000,
    toolOf: () => null,
    minTokens: 4000,
    excludeTools: new Set(),
    storedSeqs: new Set([1, 2]),
    record: () => { },
  })
  assert.deepEqual(second, [])
})

test('the placeholder title prefers the command the call carried, then the head preview', () => {
  // billion-context's buildStoredPlaceholder: the extracted command (or path,
  // pattern, url) wins; a call with none falls back to the 96-char head.
  assert.equal(toolTitle({ command: 'pnpm test -- filter\nsecond line' }, 'head', 96), 'pnpm test -- filter')
  assert.equal(toolTitle({ file_path: '/a/b.ts' }, 'head', 96), '/a/b.ts')
  assert.equal(toolTitle({ pattern: 'TODO' }, 'head', 96), 'TODO')
  assert.equal(toolTitle({ url: 'https://x/y' }, 'head', 96), 'https://x/y')
  assert.equal(toolTitle({}, 'head text', 96), 'head text')
  assert.equal(toolTitle(undefined, 'head text', 96), 'head text')
  assert.equal(toolTitle({ command: 'c'.repeat(200) }, 'head', 96).length, 96)

  const { session, meter, nodes } = harness([[{ type: 'text', text: 'r'.repeat(20000) }]])
  storeToolResults({
    session, meter, nodes,
    priceOf: () => 9000,
    toolOf: () => 'bash',
    argsOf: () => ({ command: 'pnpm exec vitest run packages/x.spec.ts' }),
    minTokens: 4000,
    excludeTools: new Set(),
    storedSeqs: new Set(),
    record: () => { },
    headOf: () => 'ignored head',
  })
  // The appended replacement carries the title, not the head.
  const appended = []
  for (let seq = 0; seq < session.seq; seq += 1) appended.push(session.eventAt(seq))
  const written = appended.filter((event) => event?.type === 'tool/result' && event.seq > 1).at(-1)
  assert.match(written.data.message.content[0].text, /pnpm exec vitest run packages\/x\.spec\.ts/)
  assert.doesNotMatch(written.data.message.content[0].text, /ignored head/)
})
