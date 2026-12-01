import test from 'node:test'
import assert from 'node:assert/strict'

import { isThin, summaryTarget, targetText } from '../src/summary/size.js'

test('a summary target is a range the model can read: 5–15% of a large unit, wider for a small one', () => {
  assert.deepEqual(summaryTarget(20000), { low: 1000, high: 3000 })
  assert.equal(targetText(21456), '1073–3218')
  const small = summaryTarget(300)
  assert.equal(small.low, 50)
  assert.equal(small.high, 51)
})

test('only a large unit can be too thin: under 3% of 5k tokens or more', () => {
  assert.equal(isThin(21456, 208), true)
  assert.equal(isThin(21456, 644), false)
  assert.equal(isThin(3000, 100), false)
})
