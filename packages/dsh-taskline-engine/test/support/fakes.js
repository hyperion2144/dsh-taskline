/**
 * Test doubles for the fold path: the DSH compaction platform contract, and a
 * session whose surface can be replaced (a system head, text nodes, an open
 * or closed turn). They carry no host state: a fold on them is judged by the
 * events it appends and the surface it leaves.
 */

export class FakeManualCompactionError extends Error {
  constructor(code, message, options) {
    super(message, options)
    this.name = 'ManualCompactionError'
    this.code = code
  }
}

export const platform = Object.freeze({
  ManualCompactionError: FakeManualCompactionError,
  compactCheckpointSource: (compactionId, sourceCommandId) => ({ kind: 'compact-checkpoint', compactionId, ...(sourceCommandId === undefined ? {} : { sourceCommandId }) }),
  checkpointSource: (compactionId, sourceCommandId, tier) => ({ kind: 'compact-checkpoint', compactionId, ...(sourceCommandId === undefined ? {} : { sourceCommandId }), ...(tier !== undefined && tier > 1 ? { tier } : {}) }),
  toolPairingBalancedBefore: () => true,
  toolPairingBalancedAfter: () => true,
  createUserMessage: ({ content, source }) => ({ id: `m-${Math.random()}`, role: 'user', content, source }),
  errorChain: (error) => ({ message: String(error?.message ?? error) }),
})

/**
 * A session with a system head and `count` text nodes of `tokens` characters
 * each (user and assistant alternating), in surface order.
 */
export function sessionOf({ count = 5, tokens = 500, openTurn = 1 }) {
  const events = new Map()
  let seq = 0
  const log = (type, data, extra = {}) => {
    const event = { seq, type, data, ...extra }
    events.set(seq, event)
    seq += 1
    return event
  }
  const surface = { nodes: [], replaceGeneration: 0 }
  if (openTurn !== null) log('turn/start', { turn: openTurn })
  for (let index = 0; index < count; index += 1) {
    const event = index === 0
      ? log('system/message', { role: 'system', content: [{ type: 'text', text: 'sys' }] })
      : log(index % 2 === 0 ? 'user/message' : 'assistant/message', index % 2 === 0
        ? { id: `u${index}`, role: 'user', content: [{ type: 'text', text: 'x'.repeat(tokens) }], source: { kind: 'user' } }
        : { message: { id: `a${index}`, role: 'assistant', content: [{ type: 'text', text: 'y'.repeat(tokens) }] } })
    surface.nodes.push(event.seq)
  }
  return {
    surface,
    get seq() {
      return seq
    },
    eventAt: (wanted) => events.get(wanted),
    snapshotEvents: () => [...events.values()],
    requestHeader: () => ({ config: { provider: 'p', model: 'm' } }),
    deriveEventMessage: (event) => event.data?.message ?? event.data,
    append(type, data, options) {
      const event = log(type, data, options)
      if (options?.surfaceOp?.op === 'replace') {
        const { startSeq, endSeq } = options.surfaceOp
        const from = surface.nodes.indexOf(startSeq)
        const to = surface.nodes.indexOf(endSeq)
        surface.nodes.splice(from, to - from + 1, event.seq)
        surface.replaceGeneration += 1
      }
      return event
    },
  }
}

/** A token meter that prices every node at `tokens`, a message by its text, and reports `factor` as its calibration when given one. */
export const meterFor = (tokens, factor) => ({
  measure: (session) => ({
    nodes: session.surface.nodes.map((seq) => ({ seq, tokens, heuristicTokens: tokens })),
    totalTokens: session.surface.nodes.length * tokens,
    ...(factor === undefined ? {} : { calibration: { factor } }),
  }),
  estimateMessage: (message) => estimateOf(message.content.map((block) => block.text ?? '').join('\n')),
})

const estimateOf = (text) => Math.ceil([...String(text ?? '')].length / 3)
