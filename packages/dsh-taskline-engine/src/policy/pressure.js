/**
 * Pressure: how full the context is, measured the way DSH's own engine does it.
 */

/**
 * @param ctx context with `tokenMeter` and `llm`
 * @param agent owner of the session
 * @returns { totalTokens, contextWindow, ratio, target } or null when nothing can be measured
 */
export async function readPressure(ctx, agent, signal) {
  const session = agent.session
  const header = typeof session.requestHeader === 'function' ? session.requestHeader() : undefined
  const target = header?.config ?? null
  let totalTokens
  try {
    totalTokens = ctx.tokenMeter.measure(session, header).totalTokens
  } catch {
    return null
  }
  let contextWindow = null
  if (target !== null) {
    try {
      const info = await ctx.llm.resolveModelInfo(target.provider, target.model, signal)
      contextWindow = info?.context?.contextWindow ?? null
    } catch {
      contextWindow = null
    }
  }
  return { totalTokens, contextWindow, ratio: contextWindow === null ? null : totalTokens / contextWindow, target }
}
