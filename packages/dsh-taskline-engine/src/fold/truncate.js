/**
 * The section of a unit no summary made smaller (the forced fold, ADR 0009):
 * the unit's own text, cut to a share of its size. A summary that is not
 * smaller than the unit folds nothing; past the hard line that must still
 * fold, and the unit's own beginning is the one text that is always smaller
 * and always true. The original stays in the log: recall returns it.
 */
import { estimateTokens } from 'dsh-taskline-core/recall'

import { CHECKPOINT_PREAMBLE, SUMMARY_CLOSE_TAG, SUMMARY_OPEN_TAG } from '../transaction/frame.js'

/** How much of a unit's text a truncated section keeps. */
export const TRUNCATED_SHARE = 0.5

/** The note a truncated section ends with: what this is, and where the rest is. */
export const TRUNCATED_NOTE = '[taskline: 已截断，只保留开头；原文在日志里，用 recall({ unitId, query }) 取回]'

/**
 * The checkpoint's own framing — the preamble and the two tags the transaction
 * wraps around the summary (transaction/frame.js). The transaction counts the
 * framed checkpoint against the span, so a truncated section leaves room for it.
 */
export const FRAME_TOKENS = estimateTokens(`${CHECKPOINT_PREAMBLE}\n\n${SUMMARY_OPEN_TAG}\n${SUMMARY_CLOSE_TAG}`)

/**
 * The first `maxTokens` tokens of a text, cut after a line.
 * @returns the kept text, '' when not even one line fits a positive budget
 */
export function truncateText(text, maxTokens) {
  const source = String(text ?? '')
  if (!(maxTokens > 0)) return ''
  if (estimateTokens(source) <= maxTokens) return source
  const kept = []
  let tokens = 0
  for (const line of source.split('\n')) {
    const size = estimateTokens(line) + (kept.length === 0 ? 0 : 1)
    if (tokens + size > maxTokens) break
    kept.push(line)
    tokens += size
  }
  if (kept.length === 0) {
    // One line larger than the whole budget: cut it by characters.
    const points = [...source.split('\n')[0]]
    let low = 0
    let high = points.length
    while (low < high) {
      const mid = Math.ceil((low + high) / 2)
      if (estimateTokens(points.slice(0, mid).join('')) <= maxTokens) low = mid
      else high = mid - 1
    }
    return points.slice(0, low).join('')
  }
  return kept.join('\n').trimEnd()
}

/**
 * A unit's section when it is truncated: the first part of its own text and
 * the note, sized to stay below the unit under the same estimator.
 * @param original the unit's own text, as recall returns it
 * @param originalTokens its estimate
 * @param routeTokens its price by the token meter, when known: the transaction
 *        compares the framed checkpoint against THAT price, so the budget
 *        follows the smaller of the two
 * @param headingTokens the `## <id> <title>` line the checkpoint puts above the section
 * @returns { body, tokens, fits } — `fits` is false when even the cut text with
 *          its heading, the note and the framing is not smaller than the unit
 */
export function truncatedSection(original, originalTokens, routeTokens, headingTokens = 0) {
  const room = Math.min(originalTokens, Number.isFinite(routeTokens) && routeTokens > 0 ? routeTokens : originalTokens)
  const budget = Math.floor(TRUNCATED_SHARE * room) - headingTokens - FRAME_TOKENS
  const kept = truncateText(original, budget - estimateTokens(TRUNCATED_NOTE) - 2)
  const body = kept === '' ? '' : `${kept}\n\n${TRUNCATED_NOTE}`
  const tokens = estimateTokens(body)
  return { body, tokens, fits: body !== '' && headingTokens + tokens + FRAME_TOKENS < room }
}

/**
 * Whether an event is a checkpoint a truncated section wrote: cut once already,
 * it is never folded again on its own.
 */
export function isTruncatedCheckpoint(event) {
  if (event?.type !== 'user/message' || event.data?.source?.kind !== 'compact-checkpoint') return false
  const content = event.data.content
  const text = typeof content === 'string' ? content : Array.isArray(content) ? content.map((block) => (block?.type === 'text' ? String(block.text ?? '') : '')).join('\n') : ''
  return text.includes(TRUNCATED_NOTE)
}
