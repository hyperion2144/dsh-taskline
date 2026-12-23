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
// Callers only read this list, and they ask for it once per step: handing back a fresh
// copy every time made a task_read over N steps copy N elements N times — tens of
// seconds on a long session. One copy per surface revision is enough.
const surfaceCache = new WeakMap()

export function surfaceSeqs(session) {
  const nodes = session?.surface?.nodes
  if (!Array.isArray(nodes)) return []
  const cached = surfaceCache.get(session)
  if (cached !== undefined && cached.source === nodes && cached.length === nodes.length) return cached.copy
  const copy = [...nodes]
  surfaceCache.set(session, { source: nodes, length: nodes.length, copy })
  return copy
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

/**
 * Turn number each surface position belongs to, and whether a turn is still open.
 *
 * A node's turn is the turn its content was written in, not the turn of the log
 * entry that happens to carry it: a checkpoint (or a pruned result, or a system
 * row the harness re-emitted) takes the turn of the newest surface node it
 * replaced. A fold lands in the middle of the surface, so by log order its
 * checkpoint looked like the open turn's first node, and the protected window
 * then started in the middle of history — or fell back to the last few nodes,
 * which renamed the units a `compress` call was folding (200k benchmark r44: a
 * unit the model had written a summary for came back as a different id, and the
 * engine wrote its summary instead, seven times in 45 turns).
 */
const SURFACE_TYPES = new Set(['system/message', 'developer/message', 'user/message', 'assistant/message', 'tool/result'])
export function turnLayout(session) {
  const nodes = surfaceSeqs(session)
  const turns = new Array(nodes.length).fill(null)
  const events = session?.snapshotEvents?.() ?? []
  let turn = null
  // The surface is not in seq order once a replacement put a younger node in
  // front of older ones (the harness re-emits the system message as a replacement
  // behind a fold), so every node is found by its seq, not by walking both lists
  // in step.
  const positionOf = new Map()
  for (let index = 0; index < nodes.length; index += 1) {
    if (!positionOf.has(nodes[index])) positionOf.set(nodes[index], index)
  }
  // The whole log is scanned even after the last node, so turn/end and a later
  // turn/start still decide whether a turn is open.
  // A turn's opening message is appended before its `turn/start` is logged, so
  // the scan above leaves it without a turn: it is claimed here by the turn it
  // opened (every user message between the previous turn's end and this turn's
  // start). Without it the open turn looks empty at its first step and the
  // protected window fell back to the last few nodes (200k benchmark r34).
  const openings = []
  const turnOf = new Map()
  const typeOf = new Map()
  const replaced = []
  let endedAt = 0
  for (const event of events) {
    if (typeof event?.seq !== 'number') continue
    if (event.type === 'turn/start') {
      turn = event.data?.turn ?? turn
      openings.push({ turn, afterSeq: endedAt, beforeSeq: event.seq })
    }
    turnOf.set(event.seq, turn)
    typeOf.set(event.seq, event.type)
    const position = positionOf.get(event.seq)
    if (position !== undefined) turns[position] = turn
    // What the node stands in for: the surface nodes among its sources (a
    // checkpoint also names the compaction's own events, which were never nodes).
    const sources = Array.isArray(event.sourceEventSeqs) ? event.sourceEventSeqs : []
    if (position !== undefined && sources.length > 0) replaced.push({ position, seq: event.seq, sources })
    if (event.type === 'turn/end') {
      turn = null
      endedAt = event.seq
    }
  }
  // The turn a log entry was written in; a turn's opening message (logged
  // before its turn/start) is claimed by the turn it opened.
  const turnWrittenIn = (seq) => {
    const written = turnOf.get(seq)
    if (written !== null && written !== undefined) return written
    if (typeOf.get(seq) !== 'user/message') return null
    const opening = openings.find((candidate) => seq > candidate.afterSeq && seq < candidate.beforeSeq)
    return opening === undefined ? null : opening.turn
  }
  for (const { position, seq, sources } of replaced) {
    let newest = null
    for (const source of sources) {
      if (typeof source !== 'number' || source === seq || !SURFACE_TYPES.has(typeOf.get(source))) continue
      if (newest === null || source > newest) newest = source
    }
    if (newest !== null) turns[position] = turnWrittenIn(newest)
  }
  for (let index = 0; index < nodes.length; index += 1) {
    if (turns[index] !== null) continue
    const seq = nodes[index]
    if (eventAt(session, seq)?.type !== 'user/message') continue
    const opening = openings.find((candidate) => seq > candidate.afterSeq && seq < candidate.beforeSeq)
    if (opening !== undefined) turns[index] = opening.turn
  }
  return { turns, openTurn: turn }
}

/**
 * Whether the open turn has not been answered yet: no node the turn owns is an
 * assistant message or a tool result. The user's message that opens the turn
 * predates its `turn/start`, and the rows the harness re-emits behind a fold
 * are neither, so both leave the turn opening. A fold that lands now rewrites
 * the surface only before the user's message, and re-bills nothing of note
 * (ADR 0010); mid-turn it would re-bill every result the turn has read.
 * @param session the session
 * @returns whether the model has not yet answered in the open turn
 */
export function turnOpening(session) {
  const { turns, openTurn } = turnLayout(session)
  if (openTurn === null) return false
  const nodes = surfaceSeqs(session)
  for (let position = 0; position < nodes.length; position += 1) {
    if (turns[position] !== openTurn) continue
    const type = eventAt(session, nodes[position])?.type
    if (type === 'assistant/message' || type === 'tool/result') return false
  }
  return true
}
