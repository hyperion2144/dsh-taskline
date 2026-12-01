/**
 * The between-step pressure check and overflow recovery the stock engine
 * registers privately, wired to taskline's own decisions. Pure wiring: the
 * engine is anything with `compactIfNeeded`, the context anything with `on`.
 */

/**
 * @param ctx context with `on` and `logger`
 * @param engine object with `compactIfNeeded(agent, trigger, signal)` and `config.maxOverflowRetries`
 * @param overflowCode the failure code that means the context window was exceeded
 * @returns the registered handlers by event name (tests)
 */
export function registerTriggers(ctx, engine, overflowCode) {
  const overflowRetries = new WeakMap()
  const handlers = {}

  handlers['agent/pre-step'] = async ({ agent, signal }, next) => {
    if (agent !== undefined && !signal.aborted) {
      try {
        const result = await engine.compactIfNeeded(agent, 'pressure', signal)
        if (result !== null) ctx.logger.info(`taskline compaction (step pressure): shadowed ${result.shadowedSeqs.length} nodes (seqs ${result.shadowedRange.start}-${result.shadowedRange.end})`)
      } catch (error) {
        ctx.logger.warn(`taskline step compaction failed: ${error instanceof Error ? error.message : String(error)}; continuing the turn`)
      }
    }
    return next()
  }

  handlers['agent/status'] = ({ agent, status }) => {
    if (status === 'idle') overflowRetries.delete(agent)
  }

  handlers['agent/request-error'] = async ({ agent, failure, signal }, next) => {
    if (agent === undefined || failure.code !== overflowCode || signal.aborted) return next()
    const retries = overflowRetries.get(agent) ?? 0
    // A forced pass can leave the context above its goal while the surface still
    // holds something a later pass can take (a summary that only a replay of the
    // trimmed prefix can write, a piece the first pass's plan did not offer yet).
    // Give the recovery more than one attempt before the request is given up on.
    if (retries >= (engine.config.maxOverflowRetries ?? 3)) return next()
    const generation = agent.session.surface.replaceGeneration
    try {
      await engine.compactIfNeeded(agent, 'context-overflow', signal)
    } catch (error) {
      // A model-free prune can land before the summary fails: durable progress
      // is enough to retry from the replacement surface.
      if (!signal.aborted && agent.session.surface.replaceGeneration > generation) {
        ctx.logger.warn(`taskline context-overflow compaction failed after durable surface progress: ${error instanceof Error ? error.message : String(error)}; retrying`)
        overflowRetries.set(agent, retries + 1)
        return { kind: 'retry' }
      }
      ctx.logger.warn(`taskline context-overflow compaction failed: ${error instanceof Error ? error.message : String(error)}`)
      return next()
    }
    if (signal.aborted || agent.session.surface.replaceGeneration <= generation) return next()
    overflowRetries.set(agent, retries + 1)
    return { kind: 'retry' }
  }

  for (const [name, handler] of Object.entries(handlers)) ctx.on(name, handler)
  return handlers
}
