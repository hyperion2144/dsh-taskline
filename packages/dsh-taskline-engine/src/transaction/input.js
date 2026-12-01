/**
 * Reconstruct the cacheable conversation prefix for a shadowed span, ported
 * from DSH's compaction-basic region module: the system head at surface node
 * 0, then the span's own derived messages in surface order. The summarizer
 * appends only its instruction after this, so the call reuses the provider's
 * prefix cache.
 */

/** The system/message at a surface head, when there is one. */
export function systemHead(session, headSeq) {
  const head = session.eventAt?.(headSeq)
  return head !== undefined && head.type === 'system/message' ? head : undefined
}

/** Derived messages the summarizer condenses, preceded by the system head when present. */
export function buildSummarizationInput(session, shadowedSeqs) {
  const header = typeof session.requestHeader === 'function' ? session.requestHeader() : undefined
  const head = systemHead(session, session.surface.nodes[0])
  const system = head === undefined ? null : session.deriveEventMessage?.(head) ?? null
  const regionMessages = shadowedSeqs
    .map((seq) => session.deriveEventMessage?.(session.eventAt(seq)))
    .filter((message) => message !== null && message !== undefined)
  return {
    ...(header?.tools === undefined ? {} : { tools: header.tools }),
    messages: system === null ? regionMessages : [system, ...regionMessages],
  }
}
