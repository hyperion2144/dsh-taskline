/**
 * The messages the summarizer replays before its instruction.
 *
 * `messages` is what DSH's own compaction hands its summarizer (ported from
 * compaction-basic's region module): the system head at surface node 0, then
 * the span's own derived messages in surface order. That is a prefix of the
 * conversation's requests only while the span starts right behind the head. A
 * span further back follows earlier checkpoints and records, and a request made
 * of the head and the span alone shares nothing with the conversation past the
 * head: the provider bills the whole span again at the uncached price (200k
 * benchmark r55: 68,286 uncached against 8,704 cached, seventeen times).
 *
 * `replay` is what the conversation itself sent up to the span's end: the head
 * and every surface node in front of the span, the span last. A request that
 * carries it is a prefix of the conversation's last request, so the provider
 * reads it from its cache and the instruction is the only new input. The
 * summarizer says where the span opens inside it (fold/replay.js).
 */

/** The system/message at a surface head, when there is one. */
export function systemHead(session, headSeq) {
  const head = session.eventAt?.(headSeq)
  return head !== undefined && head.type === 'system/message' ? head : undefined
}

/**
 * Derived messages the summarizer condenses, preceded by the system head when
 * present, and the leading replay when the surface offers one.
 * @param session the session whose surface holds the span
 * @param shadowedSeqs the span's surface seqs, in surface order
 * @returns `{ tools?, messages, replay?, spanAt?, endSeq? }`: the replay, the position
 *   where the span starts inside it and the span's last seq, left out when the span
 *   is not the last stretch of the surface up to its end
 */
export function buildSummarizationInput(session, shadowedSeqs) {
  const header = typeof session.requestHeader === 'function' ? session.requestHeader() : undefined
  const nodes = session.surface.nodes
  const head = systemHead(session, nodes[0])
  const system = head === undefined ? null : session.deriveEventMessage?.(head) ?? null
  const project = (seqs) => seqs
    .filter((seq) => session.eventAt(seq) !== undefined)
    .map((seq) => session.deriveEventMessage?.(session.eventAt(seq)))
    .filter((message) => message !== null && message !== undefined)
  const regionMessages = project(shadowedSeqs)
  const input = {
    ...(header?.tools === undefined ? {} : { tools: header.tools }),
    messages: system === null ? regionMessages : [system, ...regionMessages],
  }
  const endPos = shadowedSeqs.length === 0 ? -1 : nodes.lastIndexOf(shadowedSeqs[shadowedSeqs.length - 1])
  if (endPos === -1) return input
  const leading = project(nodes.slice(head === undefined ? 0 : 1, endPos + 1))
  // The replay stands in for the span only when it ends with the span itself.
  const aligned = leading.length >= regionMessages.length
    && regionMessages.every((message, index) => leading[leading.length - regionMessages.length + index] === message)
  if (!aligned || leading.length === 0) return input
  const replay = system === null ? leading : [system, ...leading]
  // Where the span starts inside the replay: its own messages are its last ones;
  // its last seq tells how much tail the replay leaves out.
  return { ...input, replay, spanAt: replay.length - regionMessages.length, endSeq: nodes[endPos] }
}
