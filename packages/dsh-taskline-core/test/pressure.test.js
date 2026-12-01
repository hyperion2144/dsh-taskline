import assert from 'node:assert/strict'
import test from 'node:test'

import { outputReserve, readPressure } from '../src/units/pressure.js'

const header = { config: { provider: 'p', model: 'm' }, tools: 'read' }
// One user row the text estimator puts at 100, answered by a request the provider counted at 150.
const session = {
  requestHeader: () => header,
  snapshotEvents: () => [
    { seq: 1, type: 'user/message', surfaceOp: 'append', data: { role: 'user', content: [{ type: 'text', text: 'x'.repeat(300) }] } },
    { seq: 2, type: 'assistant/message', surfaceOp: 'append', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] }, usage: { inputTokens: 150, outputTokens: 5 } } },
  ],
}
// The host's heuristic puts the same row at 90.
const tokenMeter = { measure: () => ({ nodes: [{ seq: 1, tokens: 90, heuristicTokens: 90 }], totalTokens: 90, surfaceTokens: 90, logRevision: 2 }) }
const llm = { resolveModelInfo: async () => ({ context: { contextWindow: 200_000 }, defaultMaxTokens: 65_536 }) }

test('the output a request reserves is its own max tokens, else the adapter default, else nothing', () => {
  assert.equal(outputReserve({ config: { maxTokens: 5000 } }, { defaultMaxTokens: 9000 }), 5000)
  assert.equal(outputReserve({ config: {} }, { defaultMaxTokens: 9000 }), 9000)
  assert.equal(outputReserve(undefined, undefined), 0)
  assert.equal(outputReserve({ config: { maxTokens: -5 } }, { defaultMaxTokens: 0 }), 0)
})

test('pressure: the bands judge the model window, the wall is the window less the output reserve', async () => {
  const pressure = await readPressure({ tokenMeter, llm }, session)
  // What the provider counted, not the host's heuristic. The bands judge the
  // model's whole window (bili #8153); the wall is what a request can fill.
  assert.equal(pressure.totalTokens, 150)
  assert.equal(pressure.ratio, 150 / 200_000)
  assert.equal(pressure.wallRatio, 150 / (200_000 - 65_536))
  assert.equal(pressure.usableWindow, 200_000 - 65_536)
  assert.deepEqual([pressure.contextWindow, pressure.outputReserve, pressure.target], [200_000, 65_536, header.config])
  // The request's own cap wins over the adapter's default.
  const capped = await readPressure({ tokenMeter, llm }, { ...session, requestHeader: () => ({ ...header, config: { ...header.config, maxTokens: 40_000 } }) })
  assert.deepEqual([capped.outputReserve, capped.usableWindow], [40_000, 160_000])
  // Without a route there is no window to put the total against; the total is still what the provider counted.
  const unrouted = await readPressure({ tokenMeter, llm }, { ...session, requestHeader: () => undefined })
  assert.deepEqual([unrouted.totalTokens, unrouted.usableWindow, unrouted.ratio], [150, null, null])
  // A model that reports no window either.
  const unknown = await readPressure({ tokenMeter, llm: { resolveModelInfo: async () => ({}) } }, session)
  assert.deepEqual([unknown.usableWindow, unknown.outputReserve, unknown.ratio], [null, 0, null])
  // A meter that cannot measure: nothing to decide on.
})
