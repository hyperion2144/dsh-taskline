import test from 'node:test'
import assert from 'node:assert/strict'

import { MAX_SUMMARY_CHARS, MIN_SUMMARY_CHARS } from '../src/summary/size.js'

test('a summary runs between a floor and a ceiling, counted in characters: 50 and 20000, as billion-context has them', () => {
  assert.equal(MIN_SUMMARY_CHARS, 50)
  assert.equal(MAX_SUMMARY_CHARS, 20_000)
})
