/**
 * Node prices calibrated to what the provider counted (review #75).
 *
 * DSH's token meter prices every node with one fixed heuristic and anchors only
 * the total to the provider's usage. That heuristic underprices CJK text by
 * about half, and it is the same number during the session and after a restart:
 * the foldable list, the nudge's summary ceiling and the "is the summary
 * smaller than its unit" decisions were all working on it. A 1,365-token gap
 * listed at 881, its ceiling at 440, and a 1,012-token summary came back as
 * not smaller than its unit.
 *
 * So the nodes are priced again from their own text. Each node goes through the
 * CJK-aware estimator (`recall/select.js`), and one factor scales those
 * estimates until the nodes of the latest request that reported usage add up
 * to what the provider counted for that request, less its tool schemas. The
 * factor comes from the log, so it is the same before and after a restart.
 */
import { messageText } from '../attribution/anchors.js'
import { surfaceOf } from '../model/surface.js'
import { estimateTokens } from '../recall/select.js'

/** The factor never leaves this band: a bad usage record must not turn the plan upside down. */
export const CALIBRATION_MIN = 0.34
export const CALIBRATION_MAX = 3

/**
 * The scale that turns text estimates into the provider's count.
 * @param options.promptTokens what the provider counted for one request's prompt
 * @param options.toolsTokens the estimated size of that request's tool schemas
 * @param options.estimateSum the text estimates of that request's surface nodes
 * @returns the factor; 1 when there is nothing to calibrate against
 */
export function calibrationFactor({ promptTokens, toolsTokens, estimateSum }) {
  const prompt = Number(promptTokens)
  const estimate = Number(estimateSum)
  if (!Number.isFinite(prompt) || prompt <= 0 || !Number.isFinite(estimate) || estimate <= 0) return 1
  const content = prompt - (Number.isFinite(Number(toolsTokens)) ? Math.max(0, Number(toolsTokens)) : 0)
  if (content <= 0) return CALIBRATION_MIN
  return Math.min(CALIBRATION_MAX, Math.max(CALIBRATION_MIN, content / estimate))
}

/**
 * The latest assistant message that reported usage: the request whose prompt
 * the provider counted. Output tokens are left out — they are not in the prompt.
 * @param events the session log, in order
 * @returns `{ index, seq, promptTokens }`, or null before the first request
 */
export function usageAnchor(events) {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event?.type !== 'assistant/message') continue
    const usage = event.data?.usage
    const prompt = promptTokensOf(usage)
    if (prompt === null) continue
    return { index, seq: event.seq, promptTokens: prompt }
  }
  return null
}

/** The prompt part of a usage record; null when the provider reported nothing usable. */
export function promptTokensOf(usage) {
  if (usage === null || typeof usage !== 'object') return null
  const input = Number(usage.inputTokens)
  const cached = Number(usage.cacheReadTokens ?? 0)
  const written = Number(usage.cacheWriteTokens ?? 0)
  if (!Number.isFinite(input)) return null
  const prompt = input + (Number.isFinite(cached) ? cached : 0) + (Number.isFinite(written) ? written : 0)
  return prompt > 0 ? prompt : null
}

/** The estimated size of a request envelope's tool schemas. */
export function toolsTokensOf(header) {
  const tools = header?.tools
  if (tools === undefined || tools === null) return 0
  try {
    return estimateTokens(typeof tools === 'string' ? tools : JSON.stringify(tools))
  } catch {
    return 0
  }
}

/**
 * The meter's measurement with every node re-priced.
 * @param options.measurement what the token meter measured
 * @param options.events the session log, in order
 * @param options.header the request envelope the measurement was made with
 * @returns the measurement with `nodes[].tokens` and `nodes[].heuristicTokens`
 *   both set to the calibrated price (consumers take the larger of the two),
 *   `surfaceTokens` their sum, `toolsTokens` the request's tool schemas, and
 *   `totalTokens` the two added: what the provider counts for the next prompt.
 *   The meter's own numbers when there is no text to price a node by
 */
export function calibratedMeasurement({ measurement, events, header }) {
  if (measurement === null || typeof measurement !== 'object' || !Array.isArray(measurement.nodes)) return measurement
  const log = Array.isArray(events) ? events : []
  const bySeq = new Map(log.map((event) => [event?.seq, event]))
  const estimateOf = (seq) => {
    const event = bySeq.get(seq)
    return event === undefined ? 0 : estimateTokens(messageText(event))
  }
  const toolsTokens = toolsTokensOf(header)
  const anchor = usageAnchor(log)
  let factor = 1
  if (anchor !== null) {
    // The surface as the anchor's request saw it: everything before the assistant
    // message that answered it.
    const anchorNodes = surfaceOf(log.slice(0, anchor.index)).nodes
    factor = calibrationFactor({
      promptTokens: anchor.promptTokens,
      toolsTokens,
      estimateSum: anchorNodes.reduce((total, seq) => total + estimateOf(seq), 0),
    })
  }
  let surfaceTokens = 0
  const nodes = measurement.nodes.map((node) => {
    const estimate = estimateOf(node.seq)
    const heuristic = Math.max(Number(node.heuristicTokens) || 0, Number(node.tokens) || 0)
    // A node with no text of its own (an image, a file block) keeps the meter's price.
    const tokens = estimate > 0 ? Math.ceil(estimate * factor) : heuristic
    surfaceTokens += tokens
    return { ...node, tokens, heuristicTokens: tokens, meterTokens: node.tokens, meterHeuristicTokens: node.heuristicTokens }
  })
  return { ...measurement, nodes, surfaceTokens, toolsTokens, totalTokens: surfaceTokens + toolsTokens, calibration: { factor, anchorSeq: anchor?.seq ?? null } }
}

/**
 * One calibrated measurement per session state: the plan, the foldable list and
 * the transaction all ask within a step, and the log does not move in between.
 * Keyed by the meter's own log revision; a meter without one is never cached.
 */
const measured = new WeakMap()

/**
 * The meter's measurement of a session in calibrated prices.
 * @param meter the host's token meter
 * @param session the session
 * @param header the request envelope to measure with (default: the session's latest)
 */
export function measureCalibrated(meter, session, header) {
  const envelope = header ?? (typeof session.requestHeader === 'function' ? session.requestHeader() : undefined)
  const measurement = meter.measure(session, envelope)
  const revision = measurement?.logRevision
  if (typeof revision !== 'number') return calibratedMeasurement({ measurement, events: session.snapshotEvents?.() ?? [], header: envelope })
  const hit = measured.get(session)
  if (hit !== undefined && hit.revision === revision && hit.envelope === envelope) return hit.result
  const result = calibratedMeasurement({ measurement, events: session.snapshotEvents?.() ?? [], header: envelope })
  measured.set(session, { revision, envelope, result })
  return result
}

/**
 * A token meter whose `measure` answers in calibrated prices; everything else
 * is the host meter's. The fold transaction compares a checkpoint with
 * `nodes[].tokens`, so it has to see the same prices as the plan.
 * @param meter the host's token meter
 */
export function calibratedMeter(meter) {
  if (meter === undefined || meter === null) return meter
  return {
    measure: (session, header) => measureCalibrated(meter, session, header),
    estimateMessage: (message) => meter.estimateMessage(message),
    contextPressure: (session) => meter.contextPressure(session),
  }
}
