import test from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

import { foldTaskEvents, validateEvent } from '../src/model/index.js'

const B = (anchorSeq) => ({ atSeq: 100, anchorSeq })

/** Plan patches against a log, append the planned events, and fold the result. */

test('a nudge-defer record validates and lands on the tree as a defer', () => {
  assert.equal(validateEvent({ op: 'nudge-defer', atSeq: 4, reason: 'waiting for the fold' }), undefined)
  assert.throws(() => validateEvent({ op: 'nudge-defer', reason: 'x' }), /nudge-defer\.atSeq is required/)
  assert.throws(() => validateEvent({ op: 'nudge-defer', atSeq: 4 }), /nudge-defer\.reason is required/)
  const tree = foldTaskEvents([
    { op: 'nudge', atSeq: 3, pressure: 0.7, totalTokens: 70_000 },
    { op: 'nudge-defer', atSeq: 4, reason: 'waiting for the fold' },
  ])
  assert.deepEqual(tree.defers, [{ atSeq: 4, reason: 'waiting for the fold' }])
  assert.equal(tree.nudges.length, 1)
})

// The op vocabulary lives in three lists that nothing but discipline kept equal:
// the `OPS` set validateEvent admits, the cases validateEvent checks, and the
// cases the tree's apply folds. `nudge-defer` was added to the engine and to
// neither of the other two, so the write was refused. This reads the three
// lists off the source and holds them together.