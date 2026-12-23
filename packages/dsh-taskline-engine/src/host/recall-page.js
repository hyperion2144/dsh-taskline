import { estimateTokens } from 'dsh-taskline-core/recall'

/**
 * One page of a whole-unit recall: the passages from `offset` tokens on, about
 * `limit` tokens in all; a passage straddling either edge is cut proportionally.
 * @returns `{ page, nextOffset }`; `nextOffset` names where the next page starts, null at the end
 */
export function pagePassages(picked, offset, limit) {
  const page = []
  let position = 0
  let used = 0
  let nextOffset = null
  for (const message of picked) {
    const size = Math.max(1, estimateTokens(message.text))
    const start = position
    position += size
    if (position <= offset) continue
    if (used >= limit) {
      nextOffset = Math.max(offset, start)
      break
    }
    const from = Math.max(0, offset - start)
    const to = Math.min(size, from + (limit - used))
    let text = message.text
    if (from > 0 || to < size) text = text.slice(Math.round(text.length * from / size), Math.round(text.length * to / size))
    page.push({ seq: message.seq, role: message.role, text })
    used += to - from
    if (to < size) {
      nextOffset = start + to
      break
    }
  }
  return { page, nextOffset }
}
