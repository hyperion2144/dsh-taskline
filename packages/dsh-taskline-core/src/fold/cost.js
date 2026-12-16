/**
 * What a fold cost the request that followed it.
 *
 * Every replacement rewrites the prefix at the fold point, so the provider's
 * prompt cache misses everything after that point once. The request right after
 * a fold therefore carries an uncached share far above the run's normal growth;
 * that excess is the fold's re-bill — the price of folding there and then, and
 * the number the fold page shows next to the summary's size.
 *
 * Usage comes as `{ seq, uncached }` per request, in log order, as the
 * projection keeps it. `uncached` is the adapter's `inputTokens`, which counts
 * the uncached part only (the cached part is reported separately).
 */

/**
 * @param events taskline events in log order
 * @param usage `{ seq, uncached }` per request, in log order
 * @returns Map<fold atSeq, number | null> — the re-billed tokens of the
 *   request that first follows each fold over the uncached growth of the request
 *   right before it; null while no request has followed yet
 */
export function rebilledByFold(events, usage) {
  const out = new Map()
  if (usage.length === 0) return out
  // Folds the same request follows (no request between them) share one re-bill:
  // the provider re-bills the tail once for the first replacement, and the later
  // ones in the same step change nothing the next request has not already lost.
  // The whole amount is charged to the first fold of such a run; the rest get 0,
  // so the sum over folds is what folding actually cost.
  const folds = events
    .filter((event) => event?.op === 'fold')
    .map((event) => (Number.isFinite(event.atSeq) ? event.atSeq : event.seq))
    .sort((left, right) => left - right)
  let charged = false
  for (let index = 0; index < folds.length; index += 1) {
    const atSeq = folds[index]
    let before = null
    let after = null
    for (const entry of usage) {
      if (entry.seq < atSeq) before = entry
      else {
        after = entry
        break
      }
    }
    if (after === null) {
      out.set(atSeq, null)
      continue
    }
    // A request between this fold and the previous one starts a new run.
    if (index > 0 && before !== null && before.seq > folds[index - 1]) charged = false
    if (charged) {
      out.set(atSeq, 0)
      continue
    }
    out.set(atSeq, Math.max(0, after.uncached - (before === null ? 0 : before.uncached)))
    charged = true
  }
  return out
}

/**
 * The session's cache ledger: every request's miss split into what was newly
 * appended since the request before, what a fold or a prune re-billed, and the
 * rest (upstream cache expiry, eviction, granularity — not ours). The split
 * is exact: input = cached + newContent + compRepay + other (ADR 0010).
 *
 * A request right after a rewrite carries its whole miss as the rewrite's
 * re-bill: the replacement moved the prefix, so nothing behind it was cached,
 * and what the rewrite folded away is not in the request any more. A request
 * with no rewrite behind it only ever misses new content or what the provider
 * lost.
 *
 * @param usage `{ seq, input, cached }` per request, in log order
 * @param rewrites seqs of folds and prunes, any order
 * @returns `{ requests, input, cached, hitRate, newContent, compRepay, other, compShare }`;
 *   `hitRate` and `compShare` null without a request
 */
export function cacheLedger(usage, rewrites) {
  const totals = { requests: 0, input: 0, cached: 0, hitRate: null, newContent: 0, compRepay: 0, other: 0, compShare: null }
  if (!Array.isArray(usage) || usage.length === 0) return totals
    const rewritten = (Array.isArray(rewrites) ? rewrites : []).map(Number).filter(Number.isFinite).sort((left, right) => left - right)
    let previous = null
    let nextRewrite = 0
    for (const entry of usage) {
        const seq = Number(entry.seq)
        const input = Math.max(0, Number(entry.input) || 0)
        const cached = Math.min(input, Math.max(0, Number(entry.cached) || 0))
        const missed = input - cached
        const growth = previous === null ? input : Math.max(0, input - previous.input)
        const newContent = Math.min(missed, growth)
        const remainder = missed - newContent
        // A rewrite that lies behind the previous request was already paid for there.
        while (nextRewrite < rewritten.length && previous !== null && rewritten[nextRewrite] <= previous.seq) nextRewrite += 1
        const afterRewrite = nextRewrite < rewritten.length && previous !== null && rewritten[nextRewrite] <= seq
    totals.requests += 1
    totals.input += input
    totals.cached += cached
    totals.newContent += newContent
    if (afterRewrite) totals.compRepay += remainder
    else totals.other += remainder
    previous = { seq: entry.seq, input }
  }
  if (totals.input > 0) {
    totals.hitRate = Number((totals.cached / totals.input).toFixed(4))
    totals.compShare = Number((totals.compRepay / totals.input).toFixed(4))
  }
  return totals
}
