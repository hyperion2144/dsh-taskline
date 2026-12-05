/**
 * Split a candidate span into foldable chunks.
 *
 * A unit is folded as one replacement, so it must stay under the chunk limit.
 * Oversized spans are cut at turn boundaries first; a single oversized turn is
 * cut at tool-pair balanced boundaries (the caller decides what is balanced).
 */

function tokensInRange(tokens, from, to) {
  let total = 0
  for (let index = from; index <= to; index += 1) total += tokens[index] ?? 0
  return total
}

function cutAt(tokens, from, to, maxChunk, boundaryAt) {
  const chunks = []
  let start = from
  let running = 0
  let lastBoundary = -1
  for (let index = from; index <= to; index += 1) {
    const size = tokens[index] ?? 0
    // Cut at the latest boundary before exceeding, so a chunk stays under the limit
    // even when the next boundary is unavailable (a tool pair still open).
    if (running + size > maxChunk && lastBoundary > start) {
      chunks.push([start, lastBoundary - 1])
      start = lastBoundary
      running = tokensInRange(tokens, start, index - 1)
      lastBoundary = -1
    }
    if (index > start && boundaryAt(index)) lastBoundary = index
    running += size
  }
  if (start <= to) chunks.push([start, to])
  return chunks
}

/**
 * @param span [fromPosition, toPosition]
 * @param tokens token count per position
 * @param turns turn number per position (null when none)
 * @param options.maxChunkTokens chunk limit
 * @param options.isCutAt(position) whether a replacement may start at this position (overrides isBalancedBefore)
 * @param options.isBalancedBefore(position) whether a replacement may start at this position
 * @returns array of [from, to] spans, each under the limit when a boundary exists
 */
export function chunkSpan(span, tokens, turns, options) {
  const { maxChunkTokens, isBalancedBefore, isCutAt } = options
  const [from, to] = span
  if (tokensInRange(tokens, from, to) <= maxChunkTokens) return [span]
  const mayCut = (index) => (isCutAt !== undefined ? isCutAt(index) : isBalancedBefore?.(index) ?? true)
  const atTurnBoundary = (index) => index > from && (turns[index] ?? null) !== (turns[index - 1] ?? null) && mayCut(index)
  const turnCut = cutAt(tokens, from, to, maxChunkTokens, atTurnBoundary)
  const balanced = (index) => mayCut(index)
  return turnCut.flatMap((piece) => (tokensInRange(tokens, piece[0], piece[1]) <= maxChunkTokens
    ? [piece]
    : cutAt(tokens, piece[0], piece[1], maxChunkTokens, balanced)))
}
