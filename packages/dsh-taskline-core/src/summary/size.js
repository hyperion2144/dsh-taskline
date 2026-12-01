/**
 * Summary length. Detail is guaranteed by the content checklist in the summary
 * spec; length only bounds it, and it is told to the model as a target range
 * instead of a ratio to compute.
 */

/** A unit this large must keep at least THIN_RATIO of itself in a summary. */
export const THIN_UNIT_TOKENS = 5000
export const THIN_RATIO = 0.03

/**
 * Target summary length for a unit: 5–15% of a large unit, a wider band for
 * a small one (whose 50-character floor is not a target).
 * @returns { low, high } in tokens
 */
export function summaryTarget(tokens) {
  const large = tokens >= THIN_UNIT_TOKENS
  const low = Math.max(50, Math.round(tokens * (large ? 0.05 : 0.03)))
  const high = Math.max(low + 1, Math.round(tokens * 0.15))
  return { low, high }
}

/** Whether a summary is too thin for its unit: a large unit keeping under THIN_RATIO. */
export function isThin(unitTokens, summaryTokens) {
  return unitTokens >= THIN_UNIT_TOKENS && summaryTokens / unitTokens < THIN_RATIO
}

/** The range as the model reads it: `200–500`. */
export function targetText(tokens) {
  const { low, high } = summaryTarget(tokens)
  return `${low}–${high}`
}
