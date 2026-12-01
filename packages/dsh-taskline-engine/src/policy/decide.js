/**
 * What to do at a step boundary: nudge the model, fold automatically, or wait.
 *
 * The model is the primary path (it writes the summaries). The engine folds by
 * itself only past the hard threshold, or once a nudge has gone unanswered for
 * the configured number of turns.
 */

/**
 * @param options.ratio current pressure (0..1+) or null
 * @param options.settings resolved taskline settings
 * @param options.nudge { active, turnsSince, handled } state of the last nudge
 * @param options.hasCandidates whether any unit (or re-fold group) can be offered to the model
 * @param options.engineCandidates whether any unit is large enough for the engine to fold by itself
 * @returns 'fold' | 'nudge' | 'wait' | 'none'
 */
export function decide({ ratio, settings, nudge, hasCandidates, engineCandidates = hasCandidates }) {
  const { softRatio, hardRatio, nudgeWaitTurns, autoFold } = settings.pressure
  if (ratio === null || ratio === undefined) return 'none'
  if (ratio >= hardRatio) return autoFold && engineCandidates ? 'fold' : 'none'
  if (ratio < softRatio || !hasCandidates) return 'none'
  if (!nudge.active) {
    // A handled nudge cools down for one turn so a fold does not trigger the next nudge at once.
    return nudge.handled && nudge.turnsSince < 1 ? 'wait' : 'nudge'
  }
  if (autoFold && engineCandidates && nudge.turnsSince >= nudgeWaitTurns) return 'fold'
  return 'wait'
}

/**
 * Take the units to fold in one transaction: the oldest, plus every later one
 * that lies entirely before the protected window, up to `maxBatchTokens` in
 * total. Units that are not adjacent are still folded together — the span from
 * the first to the last covers them all, and whatever sits between them is
 * unprotected history too.
 * @param queue candidates oldest first
 * @param maxBatchTokens batch cap; a single oversized unit folds alone
 * @returns the batch (at least one unit) and its total
 */
export function takeBatch(queue, maxBatchTokens) {
  const batch = [queue[0]]
  let total = queue[0].tokens ?? 0
  for (let index = 1; index < queue.length; index += 1) {
    const next = queue[index]
    if (total + (next.tokens ?? 0) > maxBatchTokens) break
    batch.push(next)
    total += next.tokens ?? 0
  }
  return { batch, total }
}

/**
 * Fold the oldest candidates until the measured total drops below the target.
 * Units up to the batch cap are folded as one batch (one transaction, one summary
 * call); a batch that fails is retried unit by unit, so one bad unit does not
 * hold the others back.
 * @param options.candidates units oldest first
 * @param options.measure() current total tokens
 * @param options.targetTokens stop once below this
 * @param options.minOne fold at least one even when already below target
 * @param options.maxBatchTokens largest batch (tokens); default 100000
 * @param options.foldUnit(unitOrBatch, signal) performs the transaction
 * @returns { folded, failed, last }
 * @param options.replan() fresh candidates after each fold (units oldest first)
 */
export async function foldOldest(options) {
  const { candidates, measure, targetTokens, minOne, foldUnit, signal, replan, maxBatchTokens = 100000 } = options
  const folded = []
  const failed = []
  const attempted = new Set()
  let queue = [...candidates]
  for (; ;) {
    if (queue.length === 0) break
    if (measure() < targetTokens && !(minOne && folded.length === 0)) break
    const { batch } = takeBatch(queue, maxBatchTokens)
    queue = queue.slice(batch.length)
    // The whole batch is tried first; once it failed, the units are tried one
    // by one and recorded by themselves, while the total is still above the
    // target.
    const groups = [batch, ...batch.map((entry) => [entry])]
    for (let index = 0; index < groups.length; index += 1) {
      const group = groups[index]
      const fresh = group.filter((entry) => !attempted.has(entry.id))
      if (fresh.length === 0) continue
      const whole = fresh.length === group.length ? group : fresh
      // Retries go on while the total is above the target; a fold that brought
      // it down ends the batch (the outer loop re-checks before the next one).
      if (index > 0 && folded.length + failed.length > 0 && measure() < targetTokens && !(minOne && folded.length === 0)) break
      try {
        const outcome = await foldUnit(whole.length === 1 ? whole[0] : whole, signal)
        folded.push({ unit: whole[0], batch: whole, outcome })
        for (const entry of whole) attempted.add(entry.id)
        continue
      } catch (error) {
        if (signal?.aborted === true) throw error
        // A batch that fails as a whole is not a failure of its units: they are
        // retried one by one right after, and only those are recorded.
        if (whole.length === 1) {
          attempted.add(whole[0].id)
          failed.push({ unit: whole[0], batch: whole, error })
        }
      }
    }
    // Every fold replaces a range with one checkpoint: re-plan so the next batch
    // reflects the surface as it is now (new checkpoints may have grouped).
    if (replan !== undefined) queue = replan().filter((next) => !attempted.has(next.id))
  }
  return { folded, failed, last: folded.length === 0 ? null : folded[folded.length - 1].outcome.result }
}
