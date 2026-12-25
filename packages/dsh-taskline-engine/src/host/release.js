/**
 * Release: the model's summaries exist once (ADR 0008).
 *
 * A `compress` call carries the summaries the model wrote as its arguments,
 * and the fold lands them again as the checkpoint. Left alone, every later
 * request would carry both. The call message cannot be rewritten in place
 * (DSH allows a position replacement only for user and tool messages), so
 * the release is a DSH message projection: one plugin record names the units
 * of one call whose summaries now stand as checkpoints, and the projection
 * leaves each of them out of that call: the entry keeps its unitId and no
 * longer carries a summary. Nothing is added to the surface and nothing is
 * replaced; the log keeps the original arguments, so recall and the fold page
 * still has them, and a session opened without the plugin simply shows them again.
 */
import { RELEASE_TYPE } from 'dsh-taskline-core/model'
import { RELEASED_SUMMARY, RELEASED_SUMMARY_LEGACY } from 'dsh-taskline-core/i18n'

export { RELEASED_SUMMARY, RELEASED_SUMMARY_LEGACY }

/**
 * Whether a summary is a marker left where an already-applied summary was: the
 * current instruction sentence, the pre-#106 status sentence, or an early
 * version's `[folded` placeholder. Logs already written carry the older ones,
 * so a replay must keep recognizing them (a chained release is a no-op).
 */
export const isReleased = (summary) => typeof summary === 'string'
  && (summary.trim().startsWith('[folded')
    || RELEASED_SUMMARY_LEGACY.includes(summary.trim())
    || summary.trim() === RELEASED_SUMMARY)

const isIndex = (value) => Number.isSafeInteger(value) && value >= 0
const callIdOf = (block) => block.id ?? block.callId ?? block.toolCallId
const isCallBlock = (block) => block?.type === 'tool-call' || block?.type === 'tool-use' || block?.type === 'tool_use'

/** The `compress` block of a message content, or -1. */
function compressBlockOf(content, callId) {
  // A rewrite call (taskline_rewrite) carries its new summary the same way a compress call does: released once it stands as the checkpoint.
  return content.findIndex((block) => isCallBlock(block) && callIdOf(block) === callId && (block.name === 'compress' || block.name === 'taskline_rewrite'))
}

/**
 * The projection: rewrite the one call message the record names.
 *
 * Lenient on purpose: a record whose target is not a current surface node, is
 * not the assistant message carrying that `compress` call, or is malformed
 * changes nothing — a projection that threw would keep the whole session from
 * loading.
 * @param event the `plugin:taskline/release` record
 * @param context { nodes, events, baseSeq, messages } as DSH hands them
 * @returns the changed messages keyed by their original seq
 */
export function projectRelease(event, context) {
  const empty = () => new Map()
  const data = event?.data
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return empty()
  if (!isIndex(data.callSeq) || typeof data.callId !== 'string' || !Array.isArray(data.units) || data.units.some((id) => typeof id !== 'string')) return empty()
  if (!context.nodes.includes(data.callSeq)) return empty()
  const source = context.events[data.callSeq - context.baseSeq]
  if (source?.type !== 'assistant/message') return empty()
  const message = context.messages.get(data.callSeq) ?? source.data?.message
  if (message === null || message === undefined || !Array.isArray(message.content)) return empty()
  const index = compressBlockOf(message.content, data.callId)
  if (index === -1) return empty()
  const block = message.content[index]
  const raw = block.arguments ?? block.input
  let args = raw
  if (typeof raw === 'string') {
    try {
      args = JSON.parse(raw)
    } catch {
      return empty()
    }
  } else if (args !== null && typeof args === 'object') {
    // A parsed input is the log's own object: copy it before changing its units.
    args = { ...args }
  }
  if (args === null || typeof args !== 'object' || !Array.isArray(args.units)) return empty()
  const released = new Set(data.units)
  let changed = false
  args.units = args.units.map((entry) => {
    // Already a marker means this unit was released before: rewriting it would report a
    // change that is not one (a chained release must be a no-op).
    if (entry === null || typeof entry !== 'object' || !released.has(entry.unitId) || typeof entry.summary !== 'string' || isReleased(entry.summary)) return entry
    changed = true
    // Replace, do not delete: a missing `summary` breaks the tool's schema on every
    // replay (the host fills it with an empty string), while this marker says exactly
    // what happened to it — the summary is in the checkpoint now.
    return { ...entry, summary: RELEASED_SUMMARY }
  })
  if (!changed) return empty()
  const content = [...message.content]
  // The block keeps the shape it was written in: a raw JSON string, or a parsed input.
  content[index] = typeof block.arguments === 'string' ? { ...block, arguments: JSON.stringify(args) } : { ...block, input: args }
  return new Map([[data.callSeq, { ...message, content }]])
}

/**
 * The definition the engine host registers on the sessions service.
 *
 * One object identity per process (keyed by a global symbol): session-store
 * remembers the exact projection objects a live surface used and refuses
 * further reads once that object leaves the registered list. A hot reload or
 * plugin update re-evaluates this module; keeping the object in a global slot
 * and pointing `project` at the latest module's implementation lets the
 * registered definition survive the reload and still pick up new code.
 */
const PROJECTION_SLOT = Symbol.for('dsh-taskline.releaseProjection')
const PROJECTION_IMPL_SLOT = Symbol.for('dsh-taskline.releaseProjectionImpl')
globalThis[PROJECTION_IMPL_SLOT] = projectRelease
export const releaseProjection = (globalThis[PROJECTION_SLOT] ??= Object.freeze({
  type: RELEASE_TYPE,
  project(event, context) {
    const impl = globalThis[PROJECTION_IMPL_SLOT]
    return typeof impl === 'function' ? impl(event, context) : new Map()
  },
}))

/** The assistant message that carries a tool call, by its call id. */
export function callMessageOf(events, callId) {
  for (const event of events) {
    if (event?.type !== 'assistant/message') continue
    const content = event.data?.message?.content
    if (Array.isArray(content) && content.some((block) => isCallBlock(block) && callIdOf(block) === callId)) return event.seq
  }
  return null
}

/**
 * Record that the listed units' summaries of one `compress` call are folded.
 * @param append(session, data) writes the record (the host's taskline record channel)
 * @returns the number of units released, 0 when the call message cannot be found
 */
export function releaseSummaries(session, callId, unitIds, append) {
  if (unitIds.length === 0 || typeof callId !== 'string') return 0
  const callSeq = callMessageOf(session.snapshotEvents?.() ?? [], callId)
  if (callSeq === null) return 0
  append(session, { callSeq, callId, units: [...unitIds] })
  return unitIds.length
}
