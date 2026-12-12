/**
 * Spans the engine's own summary could not make smaller than their text
 * (review #66). The engine does not write them again until their ends move — a
 * unit grows out of the protected window — since each attempt is a
 * summarization request for a fold that cannot land. The model may still fold
 * them with a summary of its own.
 */

/** Enough remembered spans to cover a long session; the oldest go first. */
const LIMIT = 200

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
 * @param set the remembered span keys
 * @param folded foldOldest's landed batches ({ batch, outcome })
 * @param failed foldOldest's failed units ({ unit, error })
 */
export function rememberUnfoldable(set, folded, failed) {
  for (const failure of failed) {
    if (failure.error?.code === 'NOT_SMALLER') set.add(spanKey(failure.unit))
  }
  for (const entry of folded) {
    for (const excluded of entry.outcome?.excluded ?? []) {
      const unit = entry.batch.find((candidate) => candidate.id === excluded.unitId)
      if (unit !== undefined) set.add(spanKey(unit))
    }
  }
  for (const key of set) {
    if (set.size <= LIMIT) break
    set.delete(key)
  }
}
