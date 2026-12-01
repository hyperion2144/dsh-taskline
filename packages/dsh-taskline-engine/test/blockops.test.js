import assert from 'node:assert/strict'
import test from 'node:test'

import { checkpointTextOf, RETIRED_PATTERN, retireRow, rewriteRow } from '../src/host/blockops.js'

const event = (text) => ({ data: { source: { kind: 'compact-checkpoint', tier: 2 }, content: [{ type: 'text', text }] } })

test('retireRow leaves a recall pointer, and the pattern recognizes it', () => {
  const row = retireRow('t-3')
  assert.match(row, /^\[taskline\] retired t-3:/)
  assert.match(row, /recall\(\{ unitId: "t-3" \}\)/)
  assert.ok(RETIRED_PATTERN.test(row))
  assert.equal(RETIRED_PATTERN.test('## t-3 work\nsummary'), false)
})

test('checkpointTextOf reads a row whose content is blocks or a plain string', () => {
  assert.equal(checkpointTextOf(event('## t-1 one\nbody')), '## t-1 one\nbody')
  assert.equal(checkpointTextOf({ data: { content: 'plain' } }), 'plain')
  assert.equal(checkpointTextOf(undefined), '')
})

test('rewriteRow keeps the heading, or builds one from the record', () => {
  const record = { unitId: 't-5', title: 'ports' }
  // The row's own heading stays; the body is the new summary.
  assert.equal(rewriteRow(event('## t-5 old title\nold body'), record, 'new body'), '## t-5 old title\nnew body')
  // A row without a heading (retired, or hand-edited) gets one from the record.
  assert.equal(rewriteRow(event('no heading'), record, 'body'), '## t-5 ports\nbody')
  // The summary is trimmed; whitespace around it never lands in the checkpoint.
  assert.equal(rewriteRow(event('## t-5 x\nold'), record, '  spaced  '), '## t-5 x\nspaced')
})
