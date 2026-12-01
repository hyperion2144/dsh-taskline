/**
 * Recall selection: which original text comes back, and how much.
 *
 * Pure text handling. The engine appends the result; nothing here touches a
 * session.
 */

import { surfaceHistory } from '../model/surface.js'

/** Rough token estimate for a cap check (CJK-heavy text prices near 1 char/token). */
export function estimateTokens(text) {
  const chars = [...String(text ?? '')].length
  const cjk = (String(text ?? '').match(/[\u3400-\u9fff\uf900-\ufaff]/g) ?? []).length
  return Math.ceil((chars - cjk) / 3) + cjk
}

/** Tool results that only echo taskline state (the tree as JSON), or text an earlier recall already returned: noise in a corpus, like the injected rows. */
const STATE_ECHO_TOOLS = new Set(['task_tree', 'task_tasks', 'task_read', 'recall'])

// The positional history of a session's surface, replayed once per log length.
const histories = new WeakMap()

/** What a range's two ends mean in this session: surface positions, or none when the log cannot place them. */
function historyOf(session, events) {
  const known = histories.get(session)
  if (known !== undefined && known.length === events.length) return known
  const history = surfaceHistory(events)
  const entry = { length: events.length, history, index: history === null ? null : new Map(history.map((seq, position) => [seq, position])) }
  histories.set(session, entry)
  return entry
}

/**
 * The events a range covers. Its two ends are surface positions: the nodes
 * from one through the other in surface order. Seq numbers do not ascend along
 * the surface (a model switch inserts a fresh system row mid-history), so a
 * numeric interval would take in other units' nodes. Without a history the
 * numeric interval stands in.
 */
function eventsBetween(events, entry, fromSeq, toSeq) {
  const from = entry.index?.get(fromSeq)
  const to = entry.index?.get(toSeq)
  if (entry.history === null || from === undefined || to === undefined) {
    return events.filter((event) => event.seq >= fromSeq && event.seq <= toSeq).sort((left, right) => left.seq - right.seq)
  }
  const bySeq = new Map(events.map((event) => [event.seq, event]))
  const picked = []
  for (let position = Math.min(from, to); position <= Math.max(from, to); position += 1) {
    const event = bySeq.get(entry.history[position])
    if (event !== undefined) picked.push(event)
  }
  return picked
}

/** Surface positions of a range's two ends; null when the log cannot place them. */
export function spanPositions(session, fromSeq, toSeq) {
  const events = (session.snapshotEvents?.() ?? []).filter((event) => typeof event?.seq === 'number')
  const { index } = historyOf(session, events)
  const from = index?.get(fromSeq)
  const to = index?.get(toSeq)
  if (from === undefined || to === undefined) return null
  return { start: Math.min(from, to), end: Math.max(from, to) }
}

/**
 * Original message text of a range, as [{ seq, role, origin, text }] — one
 * entry per content block, oldest first on the surface, the originals behind
 * checkpoints included: the way recall returns a folded unit.
 */
export function spanMessages(session, fromSeq, toSeq) {
  const events = (session.snapshotEvents?.() ?? []).filter((event) => typeof event?.seq === 'number')
  return messagesOf(eventsBetween(events, historyOf(session, events), fromSeq, toSeq), false)
}

/**
 * The text a range holds on the surface right now, in the same shape: what a
 * replacement of the range swaps out. A re-fold group's nodes are checkpoints,
 * and their own text counts, not the originals they stand for.
 */
export function surfaceMessages(session, fromSeq, toSeq) {
  const nodes = session.surface?.nodes ?? []
  const from = nodes.indexOf(fromSeq)
  const to = nodes.indexOf(toSeq)
  if (from === -1 || to === -1) return []
  const events = new Map((session.snapshotEvents?.() ?? []).filter((event) => typeof event?.seq === 'number').map((event) => [event.seq, event]))
  const picked = []
  for (let position = Math.min(from, to); position <= Math.max(from, to); position += 1) {
    const seq = nodes[position]
    const event = session.eventAt?.(seq) ?? events.get(seq)
    if (event !== undefined && event !== null) picked.push(event)
  }
  return messagesOf(picked, true)
}

/** The surface text of a range as one block, the way recall lays it out. */
export function surfaceText(session, fromSeq, toSeq) {
  return surfaceMessages(session, fromSeq, toSeq).map((message) => `[seq ${message.seq} · ${message.role}]\n${message.text}`).join('\n\n')
}

function messagesOf(selected, withCheckpoints) {
  const out = []
  // Which tool a result answers, by call id: read from the tool-call blocks before it.
  const toolByCall = new Map()
  for (const event of selected) {
    const seq = event.seq
    // The log's own record of a call: its name answers which tool a result belongs to.
    if (event.type === 'tool/call') {
      const callId = event.data?.callId ?? event.data?.id
      if (typeof callId === 'string') toolByCall.set(callId, String(event.data?.name ?? ''))
      const text = blockText({ name: event.data?.name, arguments: event.data?.arguments ?? event.data?.input })
      if (text.trim().length > 0) out.push({ seq, role: 'assistant', origin: 'call', text })
      continue
    }
    const message = event.data?.message ?? event.data
    const content = message?.content
    const role = String(message?.role ?? event.type.split('/')[0])
    if (event.type === 'tool/result') {
      if (STATE_ECHO_TOOLS.has(toolByCall.get(message?.toolCallId))) continue
      const text = typeof content === 'string' ? content : Array.isArray(content) ? content.map((block) => (block?.type === 'text' ? String(block.text ?? '') : '')).filter(Boolean).join('\n') : ''
      if (text.trim().length > 0) out.push({ seq, role, origin: 'result', text })
      continue
    }
    // Rows the harness injects every step (taskline state, time, runtime
    // context, the skill catalog) are regenerated, not remembered: they are
    // noise in a corpus and stay out.
    if (!withCheckpoints && event.type === 'user/message' && message?.source?.kind !== undefined && message.source.kind !== 'user') continue
    if (typeof content === 'string') {
      if (content.trim().length > 0) out.push({ seq, role, origin: 'user', text: content })
      continue
    }
    if (!Array.isArray(content)) continue
    for (const block of content) {
      if (block?.type === 'tool-call' || block?.type === 'tool_use') {
        const id = block.id ?? block.callId ?? block.toolCallId
        if (id !== undefined) toolByCall.set(id, String(block.name ?? block.toolName ?? ''))
        // The commands the model ran are part of the record: their arguments
        // are searchable, not only their output.
        const text = blockText(block)
        if (text.trim().length > 0) out.push({ seq, role, origin: 'call', text })
      } else if (block?.type === 'text') {
        const text = String(block.text ?? '')
        if (text.trim().length > 0) out.push({ seq, role, origin: 'text', text })
      }
    }
  }
  return out
}

/** The original text of a range as one block, the way recall returns it. */
export function originalText(session, fromSeq, toSeq) {
  return spanMessages(session, fromSeq, toSeq).map((message) => `[seq ${message.seq} · ${message.role}]\n${message.text}`).join('\n\n')
}

/** The searchable text of one tool-call block: its tool name and arguments. */
function blockText(block) {
  const input = block.arguments ?? block.input
  let args = ''
  if (typeof input === 'string') args = input
  else if (input !== undefined && input !== null) {
    try {
      args = JSON.stringify(input)
    } catch {
      args = ''
    }
  }
  return `${String(block.name ?? block.toolName ?? 'tool')} ${args}`
}

function paragraphs(text) {
  return String(text ?? '')
    .split(/\n\s*\n|\n(?=[-*]\s|\d+[.)]\s|#{1,6}\s)/)
    .map((piece) => piece.trim())
    .filter((piece) => piece.length > 0)
}

/** Every passage of the corpus that matches a query term, with its score. */
function scorePassages(messages, query) {
  const terms = [...new Set(String(query ?? '').split(/\s+/).map((term) => term.trim().toLowerCase()).filter((term) => term.length > 0))]
  if (terms.length === 0) return { terms, candidates: [] }
  const candidates = []
  for (const message of messages) {
    for (const piece of paragraphs(message.text)) {
      const lower = piece.toLowerCase()
      let hits = 0
      let distinct = 0
      let first = -1
      for (const term of terms) {
        let from = 0
        let seen = false
        while (from <= lower.length) {
          const found = lower.indexOf(term, from)
          if (found === -1) break
          hits += 1
          seen = true
          if (first === -1 || found < first) first = found
          from = found + term.length
        }
        if (seen) distinct += 1
      }
      if (hits === 0) continue
      candidates.push({ seq: message.seq, role: message.role, origin: message.origin ?? 'text', piece, hits, distinct, first })
    }
  }
  return { terms, candidates }
}

/** A tool result is evidence; the model's own words and the user's come first. */
const originWeight = (origin) => (origin === 'result' ? 1 : 0)

/** Most distinct terms first, then most hits, then prose before tool output, then the shorter passage; ties keep log order. */
function byRelevance(left, right) {
  return right.distinct - left.distinct || right.hits - left.hits || originWeight(left.origin) - originWeight(right.origin) || left.piece.length - right.piece.length
}

/**
 * Pick the passages that answer a query.
 * @param messages [{ seq, role, origin?, text }] in order
 * @param query free text; terms are whitespace-separated, matched case-insensitively, OR'ed
 * @param options.maxChars per snippet (longer paragraphs are cut around the first hit)
 * @param options.maxSnippets number of snippets returned
 * @returns [{ seq, role, text }] — an identical passage appears once; passages
 *          matching more distinct terms rank first, then more hits, then prose
 *          (assistant text, tool-call arguments, user text) before tool results
 */
export function selectSnippets(messages, query, options = {}) {
  const maxChars = options.maxChars ?? 600
  const maxSnippets = options.maxSnippets ?? 8
  const { candidates } = scorePassages(messages, query)
  // The same line repeated every step (a re-run command, a pasted status)
  // answers once.
  const seen = new Set()
  return candidates
    .filter((candidate) => {
      if (seen.has(candidate.piece)) return false
      seen.add(candidate.piece)
      return true
    })
    .sort(byRelevance)
    .slice(0, maxSnippets)
    .map((candidate) => ({ seq: candidate.seq, role: candidate.role, text: cut(candidate.piece, candidate.first, maxChars) }))
}

function cut(piece, first, maxChars) {
  if (piece.length <= maxChars) return piece
  const start = Math.max(0, first - Math.floor(maxChars / 3))
  return `…${piece.slice(start, start + maxChars)}…`
}

/** Folded units per search: how many units and passages per unit. */
export const SEARCH_UNITS = 8

/**
 * Locate the folded units a query lives in, before recall appends anything:
 * the model finds the unitId here, then recalls that unit. Units rank by the
 * query terms they match (most distinct terms, then most hits), oldest first
 * among equals; `offset` pages through them.
 * @param records [{ unitId, title, fromSeq, toSeq }] folded units, oldest first
 * @param options.offset units skipped before the page
 * @returns { units: [{ unitId, title, fromSeq, toSeq, hits, terms, passages }], total, offset, omitted }
 */
export function searchUnits(records, session, query, options = {}) {
  const maxUnits = options.maxUnits ?? SEARCH_UNITS
  const perUnit = options.perUnit ?? 2
  const offset = Math.max(0, options.offset ?? 0)
  const matched = []
  for (const record of records) {
    const messages = spanMessages(session, record.fromSeq, record.toSeq)
    const { candidates } = scorePassages(messages, query)
    if (candidates.length === 0) continue
    const seen = new Set()
    const unique = candidates.filter((candidate) => (seen.has(candidate.piece) ? false : (seen.add(candidate.piece), true)))
    const hits = unique.reduce((sum, candidate) => sum + candidate.hits, 0)
    const terms = new Set(unique.flatMap((candidate) => matchTerms(candidate.piece, query))).size
    const passages = unique.sort(byRelevance).slice(0, perUnit).map((candidate) => ({ seq: candidate.seq, role: candidate.role, text: cut(candidate.piece, candidate.first, options.maxChars ?? 600) }))
    matched.push({ unitId: record.unitId, title: record.title ?? '', fromSeq: record.fromSeq, toSeq: record.toSeq, hits, terms, passages, order: matched.length })
  }
  const ranked = matched.sort((left, right) => right.terms - left.terms || right.hits - left.hits || left.order - right.order)
  const units = ranked.slice(offset, offset + maxUnits).map(({ order, ...unit }) => unit)
  return { units, total: ranked.length, offset, omitted: Math.max(0, ranked.length - offset - units.length) }
}

/** Which query terms a passage contains. */
function matchTerms(piece, query) {
  const lower = piece.toLowerCase()
  return [...new Set(String(query ?? '').split(/\s+/).map((term) => term.trim().toLowerCase()).filter((term) => term.length > 0 && lower.includes(term)))]
}

