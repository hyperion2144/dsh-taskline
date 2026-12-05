/**
 * Attribution helpers: where a message sits on the surface, and what it says.
 *
 * Attribution is decided by surface POSITION only. Seqs are log addresses; a
 * position is the index of a seq in `session.surface.nodes`. When a fold has
 * replaced a span, the anchor of an older task resolves to the checkpoint node
 * that replaced it.
 */

/** A user/message or assistant/message event carries its message in data or data.message. */
export function eventMessage(event) {
  if (event === undefined || event === null) return undefined
  const data = event.data
  if (data === null || typeof data !== 'object') return undefined
  if (data.role !== undefined || data.content !== undefined) return data
  return data.message
}

export function eventMessageId(event) {
  const message = eventMessage(event)
  return typeof message?.id === 'string' ? message.id : undefined
}

function blockText(block) {
  if (block === null || typeof block !== 'object') return ''
  switch (block.type) {
    case 'text':
      return typeof block.text === 'string' ? block.text : ''
    case 'tool-call':
    case 'tool_use': {
      const input = block.arguments ?? block.input
      if (typeof input === 'string') return input
      try {
        return input === undefined ? '' : JSON.stringify(input)
      } catch {
        return ''
      }
    }
    default:
      return ''
  }
}

/** Flattened text of a message-carrying event ('' for anything else). */
export function messageText(event) {
  const message = eventMessage(event)
  if (message === undefined) return ''
  const content = message.content
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content.map(blockText).filter(Boolean).join('\n')
}

/** Whether the event is a message-carrying surface event. */
export function isMessageEvent(event) {
  return event !== undefined && ['user/message', 'assistant/message', 'tool/result', 'system/message', 'developer/message'].includes(event.type)
}

/** The user/message events a human typed: not injections, not system reminders. */
export function isHumanMessage(event) {
  if (event?.type !== 'user/message') return false
  const message = eventMessage(event)
  if (message?.source?.kind !== undefined && message.source.kind !== 'user') return false
  const text = messageText(event).trim()
  return text.length > 0 && !text.startsWith('<system-reminder') && !text.startsWith('Time sampled while preparing')
}

/** Current surface positions as seqs. */
export function surfaceSeqs(session) {
  const nodes = session?.surface?.nodes
  return Array.isArray(nodes) ? [...nodes] : []
}

// `session.eventAt(seq)` answers undefined for log segments a replayed session has
// not loaded yet, so scans go through the full `snapshotEvents()` array, indexed
// once per session log revision.
const eventIndex = new WeakMap()

function indexOf(session) {
  const seq = session?.seq
  const cached = eventIndex.get(session)
  if (cached !== undefined && cached.seq === seq) return cached
  const index = new Map()
  const shadow = new Map()
  for (const event of session?.snapshotEvents?.() ?? []) {
    if (typeof event?.seq !== 'number') continue
    index.set(event.seq, event)
    if (Array.isArray(event.sourceEventSeqs)) {
      for (const source of event.sourceEventSeqs) shadow.set(source, event.seq)
    }
  }
  const built = { seq, index, shadow }
  eventIndex.set(session, built)
  return built
}

/** Event behind a log seq: the loaded snapshot first, the session's own lookup second. */
export function eventAt(session, seq) {
  return indexOf(session).index.get(seq) ?? session?.eventAt?.(seq)
}

/**
 * Resolve a seq to a surface position, relocating through fold checkpoints —
 * transitively, since a checkpoint can itself be re-folded into a group.
 * A relocated start anchor lands right after the checkpoint that shadowed it
 * (what remains of a task begins there); a relocated end anchor lands on it.
 * @param edge 'start' or 'end' (default) — which side of a task boundary the seq anchors
 * @returns position index, or -1 when the seq is neither on the surface nor shadowed by a checkpoint.
 */
export function positionOf(session, seq, edge = 'end') {
  const nodes = surfaceSeqs(session)
  const direct = nodes.indexOf(seq)
  if (direct !== -1) return direct
  const { shadow } = indexOf(session)
  let current = seq
  const seen = new Set()
  for (;;) {
    const next = shadow.get(current)
    if (next === undefined || seen.has(next)) return -1
    seen.add(next)
    const position = nodes.indexOf(next)
    if (position !== -1) {
      if (edge !== 'start') return position
      return position + 1 < nodes.length ? position + 1 : -1
    }
    current = next
  }
}

/** Boundary stamped now, anchored at a surface position. */
export function boundaryAtPosition(session, index) {
  const nodes = surfaceSeqs(session)
  const anchorSeq = nodes[index]
  if (anchorSeq === undefined) return undefined
  const event = eventAt(session, anchorSeq)
  const messageId = eventMessageId(event)
  return { atSeq: session.seq, anchorSeq, ...(messageId === undefined ? {} : { messageId }) }
}

/** Boundary anchored at the last surface node. */
export function lastBoundary(session) {
  const nodes = surfaceSeqs(session)
  return nodes.length === 0 ? undefined : boundaryAtPosition(session, nodes.length - 1)
}

/**
 * Boundary for a new root task: the human message that started the current turn.
 * Falls back to the position right after `afterPosition` when the turn's user
 * message already belongs to a previous task (close + create inside one turn).
 */
export function rootStartBoundary(session, { afterPosition = -1 } = {}) {
  const nodes = surfaceSeqs(session)
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const event = eventAt(session, nodes[index])
    if (event?.type === 'turn/end') continue
    if (isHumanMessage(event)) {
      if (index > afterPosition) return boundaryAtPosition(session, index)
      break
    }
  }
  const fallback = Math.min(afterPosition + 1, nodes.length - 1)
  return fallback >= 0 && fallback > afterPosition ? boundaryAtPosition(session, fallback) : lastBoundary(session)
}

/** Turn number a surface position was appended in, and whether that turn is still open. */
export function turnLayout(session) {
  const nodes = surfaceSeqs(session)
  const turns = new Array(nodes.length).fill(null)
  const events = session?.snapshotEvents?.() ?? []
  let turn = null
  let index = 0
  // The whole log is scanned even after the last node, so turn/end and a later
  // turn/start still decide whether a turn is open.
  for (const event of events) {
    if (typeof event?.seq !== 'number') continue
    if (event.type === 'turn/start') turn = event.data?.turn ?? turn
    while (index < nodes.length && nodes[index] <= event.seq) {
      if (nodes[index] === event.seq) turns[index] = turn
      index += 1
    }
    if (event.type === 'turn/end') turn = null
  }
  return { turns, openTurn: turn }
}
