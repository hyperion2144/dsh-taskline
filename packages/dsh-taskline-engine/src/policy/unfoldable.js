/**
 * Spans the engine's own summary could not make smaller than their text
 * (review #66). The engine does not write them again until their ends move — a
 * unit grows out of the protected window — since each attempt is a
 * summarization request for a fold that cannot land. The model may still fold
 * them with a summary of its own.
 */

/** Enough remembered spans to cover a long session; the oldest go first. */
const LIMIT = 200
/** How often the engine finds a span not smaller before it measures it afresh. */
const RETRIES = 3

/** A span's identity: its unit id and both of its ends. */
export const spanKey = (unit) => `${unit.id}@${unit.fromSeq}..${unit.toSeq}`

/**
 * The units the engine folds by itself: large enough to pay for a framed
 * summary, and not a span it already found it cannot make smaller.
 * @param units candidates (units and re-fold groups)
 * @param minTokens ENGINE_MIN_FOLD_TOKENS
 * @param unfoldable the remembered span keys
 */
export function engineFoldable(units, minTokens, unfoldable) {
  return units.filter((unit) => unit.tokens >= minTokens && !unfoldable.has(spanKey(unit)))
}

/**
 * Remember what one fold pass found not smaller: the units that failed alone,
 * and the units a batch left out. Seqs do not move when another span is
 * replaced, so a key stays valid until the unit's own ends change.
 *
 * The memory is not for good (A7): a span is remembered with a count, and
 * once the engine has found it not smaller `RETRIES` times the count is
 * cleared, so the next pass tries it again — a unit the model keeps not
 * folding gets another chance as the surface around it changes, instead of
 * sitting on the surface for the rest of the session.
 * @param set the remembered span keys (with counts in the paired `counts` map)
 * @param folded foldOldest's landed batches ({ batch, outcome })
 * @param failed foldOldest's failed units ({ unit, error })
 */
export function rememberUnfoldable(set, folded, failed, counts = new Map()) {
  const note = (unit) => {
    const key = spanKey(unit)
    const seen = (counts.get(key) ?? 0) + 1
    if (seen >= RETRIES) {
      // Enough attempts: forget it, and let a later pass measure it again.
      counts.delete(key)
      set.delete(key)
      return
    }
    counts.set(key, seen)
    set.add(key)
  }
  for (const failure of failed) {
    if (failure.error?.code === 'NOT_SMALLER') note(failure.unit)
  }
  for (const entry of folded) {
    for (const excluded of entry.outcome?.excluded ?? []) {
      const unit = entry.batch.find((candidate) => candidate.id === excluded.unitId)
      if (unit !== undefined) note(unit)
    }
  }
  for (const key of set) {
    if (set.size <= LIMIT) break
    set.delete(key)
    counts.delete(key)
  }
}
