import { positionOf } from '../attribution/anchors.js'

/**
 * Character count of a surface span, as the unit ceiling measures it.
 *
 * The SURFACE's text, not the log's: a tool result CCR stored on arrival shows as
 * its placeholder there, and that is what the unit really occupies (review #104:
 * counting the log kept a shrunk unit over the ceiling, so every close attempt
 * stored one more result and still failed). Tool-call blocks are not text and
 * never count; every text block counts once.
 */

/**
 * @param session the DSH session
 * @returns (fromSeq, toSeq) => characters in the span, 0 when it cannot be read
 */
export function charsOf(session) {
  // One prefix-sum run over the surface, not one walk per span: every caller asked
  // for a different (from, to) and each walk re-read every event in it, which made a
  // plan with a few hundred units quadratic over the whole session (tens of seconds).
  // The numbers are identical — a span is prefix[to + 1] - prefix[from].
  let prefix = null
  // The surface array is REPLACED when a node changes in place (CCR, shrink, fold), so
  // its identity is the invalidation stamp: a new array means the sums are stale even
  // when the length is the same.
  let prefixNodes = null
  let prefixSeq = null
  // The surface can be mutated in place (a result replaced by its placeholder), so the
  // array identity alone is not a change signal: the session's own seq moves with every
  // log append, and a span is measured inside one tool call, so that is the stamp.
  const totals = () => {
    const nodes = session.surface?.nodes ?? []
    if (prefix !== null && prefixNodes === nodes && prefixSeq === session?.seq) return prefix
    const next = new Array(nodes.length + 1)
    next[0] = 0
    for (let position = 0; position < nodes.length; position += 1) {
      next[position + 1] = next[position] + charsAt(session, nodes[position])
    }
    prefix = next
    prefixNodes = nodes
    prefixSeq = session?.seq
    return prefix
  }
  return (fromSeq, toSeq) => {
    try {
      const nodes = session.surface?.nodes ?? []
      // An original anchor seq leaves the surface when a result is replaced in place
      // (CCR / the shrink pass) OR when a fold replaces a run with a checkpoint.
      // The END side of the map puts both replacements at their own position, which
      // is what a span's characters need; the START side (+1) is only for a task
      // whose opening was folded into a checkpoint, so it is the fallback.
      let from = positionOf(session, fromSeq)
      const to = positionOf(session, toSeq)
      if (from < 0 || to < from) {
        from = positionOf(session, fromSeq, 'start')
        if (from < 0 || to < from) return 0
      }
      const sums = totals()
      if (to + 1 >= sums.length) return 0
      return sums[to + 1] - sums[from]
    } catch {
      return 0
    }
  }
}

/**
 * Text characters one surface node carries: the SURFACE's text, not the log's.
 */
function charsAt(session, seq) {
  try {
    const event = session.eventAt(seq)
    const derived = session.deriveEventMessage?.(event)
    const content = derived?.content ?? event?.data?.message?.content
    if (!Array.isArray(content)) return 0
    let total = 0
    for (const block of content) {
      if (block?.type === 'text') total += String(block.text ?? '').length
    }
    return total
  } catch {
    return 0
  }
}
