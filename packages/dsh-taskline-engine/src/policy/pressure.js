/**
 * Pressure: how full the usable window is, read the way every taskline number
 * is read — core units/pressure.js: the provider's own count, against the
 * window less the output a request reserves.
 */
import { readPressure as measurePressure } from 'dsh-taskline-core/units'

/**
 * @param ctx context with `tokenMeter` and `llm`
 * @param agent owner of the session
 * @param signal abort signal for the model lookup
 * @returns `{ totalTokens, contextWindow, outputReserve, usableWindow, ratio, target }`
 *   or null when nothing can be measured
 */
export function readPressure(ctx, agent, signal) {
  return measurePressure({ tokenMeter: ctx.tokenMeter, llm: ctx.llm }, agent.session, signal)
}
