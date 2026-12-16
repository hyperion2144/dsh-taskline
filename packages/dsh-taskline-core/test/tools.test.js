import test from 'node:test'
import assert from 'node:assert/strict'

import { CLOSED_TASKS_LIMIT, taskSummary } from '../src/host/summary.js'
import { boundariesOf } from '../src/host/tools.js'
import { foldTaskEvents } from '../src/model/index.js'

const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })

test('boundaries stop at splitEnd and always offer splitEnd itself (review #107)', () => {
  const steps = [
    { seq: 10, canCut: true },
    { seq: 12, canCut: false },
    { seq: 14, canCut: true },
    { seq: 16, canCut: true },
    { seq: 18, canCut: true },
  ]
  // 18 lies past the task's end (16): the split check refuses it, so it is not offered.
  assert.deepEqual(boundariesOf(steps, 16), [10, 14, 16])
  // splitEnd is offered even when it is no step's seq.
  assert.deepEqual(boundariesOf(steps, 15), [10, 14, 15])
  // A gap (no task end): splitEnd is the unit's own end — nothing is dropped.
  assert.deepEqual(boundariesOf(steps, 18), [10, 14, 16, 18])
})