/**
 * Pressure: the bands read the model's window; the hard line reads what a
 * request can fill.
 *
 * Two things differ from the host meter's total. The nodes are priced the way
 * the foldable list prices them (pricing.js): the host's heuristic over-reads
 * some content by a fifth, and a line drawn on it fires early. And the hard
 * line's wall is the window less the output a request reserves — messages
 * never fill that part, so the engine must not fold past it. billion-context
 * judges its percentage bands against the unreserved window (#8153); we do
 * the same, and keep the reserve only where the request really cannot fill.
 */
import { measureCalibrated } from './pricing.js'

/**
 * Output tokens one request reserves out of the context window.
 * @param header the request envelope (`config.maxTokens`)
 * @param info the resolved model info (`defaultMaxTokens`)
 * @returns the reserve, 0 when none is known
 */
export function outputReserve(header, info) {
  const reserve = header?.config?.maxTokens ?? info?.defaultMaxTokens ?? 0
  return Number.isFinite(reserve) && reserve > 0 ? Math.round(reserve) : 0
}

/**
 * Read the pressure of a session right now.
 * @param services `{ tokenMeter, llm }` the host's services
 * @param session the session to measure
 * @param signal abort signal for the model lookup
 * @returns `{ totalTokens, contextWindow, outputReserve, usableWindow, ratio, wallRatio, target }`,
 *   or null when nothing can be measured. `ratio` — what the bands judge — is
 *   the total over the model's window; `usableWindow` is the window less the
 *   output reserve (the hard line's wall) and `wallRatio` the total over it.
 */
export async function readPressure(services, session, signal = undefined) {
  const header = typeof session.requestHeader === 'function' ? session.requestHeader() : undefined
  const target = header?.config ?? null
  let totalTokens
  try {
    totalTokens = measureCalibrated(services.tokenMeter, session, header).totalTokens
  } catch {
    return null
  }
  let contextWindow = null
  let reserve = 0
  if (target !== null) {
    try {
      const info = await services.llm.resolveModelInfo(target.provider, target.model, signal)
      contextWindow = info?.context?.contextWindow ?? null
      reserve = outputReserve(header, info)
    } catch {
      contextWindow = null
      reserve = 0
    }
  }
  const usableWindow = Number.isFinite(contextWindow) && contextWindow > 0 ? Math.max(1, contextWindow - reserve) : null
  return {
    totalTokens,
    contextWindow,
    outputReserve: reserve,
    usableWindow,
    ratio: contextWindow === null ? null : totalTokens / contextWindow,
    wallRatio: usableWindow === null ? null : totalTokens / usableWindow,
    target,
  }
}
