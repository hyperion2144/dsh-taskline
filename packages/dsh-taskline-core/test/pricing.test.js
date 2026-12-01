import assert from 'node:assert/strict'
import test from 'node:test'

import { estimateTokens } from '../src/recall/select.js'
import { CALIBRATION_MAX, CALIBRATION_MIN, calibratedMeasurement, calibratedMeter, calibrationFactor, promptTokensOf, toolsTokensOf, usageAnchor } from '../src/units/pricing.js'

const userRow = (seq, text) => ({ seq, type: 'user/message', surfaceOp: 'append', data: { role: 'user', content: [{ type: 'text', text }] } })
const imageRow = (seq) => ({ seq, type: 'user/message', surfaceOp: 'append', data: { role: 'user', content: [{ type: 'image', image: 'x' }] } })
const toolRow = (seq, text) => ({ seq, type: 'tool/result', surfaceOp: 'append', data: { message: { role: 'tool', toolCallId: `c${seq}`, content: [{ type: 'text', text }] } } })
const reply = (seq, usage) => ({ seq, type: 'assistant/message', surfaceOp: 'append', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] }, usage } })

test('the calibration factor is the provider count over the text estimate, less the tool schemas, held in a band', () => {
  // Nothing to calibrate against yet: the first request has not come back.
  assert.equal(calibrationFactor({ promptTokens: null, toolsTokens: 0, estimateSum: 900 }), 1)
  assert.equal(calibrationFactor({ promptTokens: 0, toolsTokens: 0, estimateSum: 900 }), 1)
  assert.equal(calibrationFactor({ promptTokens: 900, toolsTokens: 0, estimateSum: 0 }), 1)
  // 1,350 counted for 900 estimated: one and a half.
  assert.equal(calibrationFactor({ promptTokens: 1350, toolsTokens: 0, estimateSum: 900 }), 1.5)
  // The tool schemas are part of the count, not of the surface.
  assert.equal(calibrationFactor({ promptTokens: 1450, toolsTokens: 100, estimateSum: 900 }), 1.5)
  // A bad record cannot turn the plan upside down.
  assert.equal(calibrationFactor({ promptTokens: 50, toolsTokens: 100, estimateSum: 900 }), CALIBRATION_MIN)
  assert.equal(calibrationFactor({ promptTokens: 90000, toolsTokens: 0, estimateSum: 900 }), CALIBRATION_MAX)
})

test('the usage anchor is the latest reply that reported a prompt, counted with its cache reads and writes', () => {
  assert.equal(usageAnchor([]), null)
  // A reply that reported nothing usable is skipped.
  assert.equal(usageAnchor([reply(3, undefined), reply(5, { outputTokens: 12 })]), null)
  const events = [userRow(1, 'hi'), reply(3, { inputTokens: 100, cacheReadTokens: 20, cacheWriteTokens: 5, outputTokens: 9 }), userRow(4, 'again'), reply(6, { inputTokens: 300 })]
  assert.deepEqual(usageAnchor(events), { index: 3, seq: 6, promptTokens: 300 })
  assert.equal(promptTokensOf({ inputTokens: 100, cacheReadTokens: 20, cacheWriteTokens: 5 }), 125)
  assert.equal(promptTokensOf({ cacheReadTokens: 20 }), null)
  assert.equal(promptTokensOf('x'), null)
})

test('tool schemas are priced by their JSON, zero when there are none', () => {
  assert.equal(toolsTokensOf(undefined), 0)
  assert.equal(toolsTokensOf({}), 0)
  assert.equal(toolsTokensOf({ tools: [{ name: 'read' }] }), estimateTokens(JSON.stringify([{ name: 'read' }])))
  assert.equal(toolsTokensOf({ tools: 'read' }), estimateTokens('read'))
})

test('nodes are priced by their own text, scaled to what the provider counted for the latest request', () => {
  // 1,000 CJK characters estimate at 1,000; the meter's heuristic says 250.
  const cjk = '中'.repeat(1000)
  // 1,200 Latin characters estimate at 400; the heuristic says 300.
  const latin = 'a'.repeat(1200)
  const meterNodes = [{ seq: 1, tokens: 250, heuristicTokens: 250 }, { seq: 2, tokens: 300, heuristicTokens: 300 }]
  const measurement = { nodes: meterNodes, logRevision: 7 }
  const header = {}

  // The provider counted 1,400 for a surface the text estimator puts at 1,400:
  // the CJK text alone accounts for the gap the heuristic left.
  const exact = calibratedMeasurement({ measurement, events: [userRow(1, cjk), toolRow(2, latin), reply(3, { inputTokens: 1400, outputTokens: 10 })], header })
  assert.deepEqual(exact.nodes.map((node) => node.tokens), [1000, 400])
  assert.deepEqual(exact.nodes.map((node) => node.heuristicTokens), [1000, 400])
  assert.equal(exact.surfaceTokens, 1400)
  assert.deepEqual(exact.calibration, { factor: 1, anchorSeq: 3 })
  // The meter's own numbers stay on the node for anyone who needs them.
  assert.equal(exact.nodes[0].meterTokens, 250)

  // Counted 2,100: every node takes the same one and a half (review #75: a
  // 1,365-token gap listed at 881).
  const scaled = calibratedMeasurement({ measurement, events: [userRow(1, cjk), toolRow(2, latin), reply(3, { inputTokens: 2100, cacheReadTokens: 0 })], header })
  assert.deepEqual(scaled.nodes.map((node) => node.tokens), [1500, 600])
  assert.equal(scaled.surfaceTokens, 2100)
  assert.equal(scaled.calibration.factor, 1.5)

  // The schemas are left out of the scale: they are counted, but not on the surface.
  const toolHeader = { tools: [{ name: 'read' }] }
  const withTools = calibratedMeasurement({ measurement, events: [userRow(1, cjk), toolRow(2, latin), reply(3, { inputTokens: 2100 })], header: toolHeader })
  assert.equal(withTools.calibration.factor, (2100 - toolsTokensOf(toolHeader)) / 1400)
  assert.ok(toolsTokensOf(toolHeader) > 0)

  // The total a line is drawn against: the surface plus the schemas, what the provider counts for the next prompt.
  assert.equal(withTools.toolsTokens, toolsTokensOf(toolHeader))
  assert.equal(withTools.totalTokens, withTools.surfaceTokens + toolsTokensOf(toolHeader))

  // Before the first reply, or when the record is unusable, the text estimate stands alone.
  const fresh = calibratedMeasurement({ measurement, events: [userRow(1, cjk), toolRow(2, latin)], header })
  assert.deepEqual(fresh.nodes.map((node) => node.tokens), [1000, 400])
  assert.deepEqual(fresh.calibration, { factor: 1, anchorSeq: null })

  // The factor comes from the log, so a restarted session reads the same one.
  const restarted = calibratedMeasurement({ measurement, events: [userRow(1, cjk), toolRow(2, latin), reply(3, { inputTokens: 2100 }), userRow(4, 'next')], header })
  assert.equal(restarted.calibration.factor, 1.5)
  assert.equal(restarted.calibration.anchorSeq, 3)

  // A node with no text of its own keeps the meter's price.
  const picture = calibratedMeasurement({ measurement: { nodes: [{ seq: 4, tokens: 77, heuristicTokens: 77 }] }, events: [imageRow(4)], header })
  assert.equal(picture.nodes[0].tokens, 77)
  assert.equal(picture.surfaceTokens, 77)

  // Nothing to price: the measurement passes through.
  assert.equal(calibratedMeasurement({ measurement: null, events: [], header }), null)
  assert.deepEqual(calibratedMeasurement({ measurement: {}, events: [], header }), {})
})

test('the calibrated meter measures in calibrated prices and leaves the rest to the host meter', () => {
  assert.equal(calibratedMeter(undefined), undefined)
  const calls = []
  const host = {
    measure: (session, header) => { calls.push(['measure', session, header]); return { nodes: [{ seq: 1, tokens: 250, heuristicTokens: 250 }], logRevision: 1 } },
    estimateMessage: (message) => { calls.push(['estimateMessage', message]); return 42 },
    contextPressure: (session) => { calls.push(['contextPressure', session]); return { ratio: 0.5 } },
  }
  const meter = calibratedMeter(host)
  const session = { snapshotEvents: () => [userRow(1, '中'.repeat(100))] }
  const measured = meter.measure(session, { tools: [] })
  assert.equal(measured.nodes[0].tokens, 100)
  assert.equal(calls[0][0], 'measure')
  assert.equal(meter.estimateMessage({ role: 'user', content: 'x' }), 42)
  assert.deepEqual(meter.contextPressure(session), { ratio: 0.5 })
  assert.deepEqual(calls.map((call) => call[0]), ['measure', 'estimateMessage', 'contextPressure'])
})
