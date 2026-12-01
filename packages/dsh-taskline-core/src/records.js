/**
 * Taskline plugin records: the only way task facts reach the session log.
 */
import { appendPluginRecord, pluginRecordOf } from '@deepseek-ai/dsh-session'

import { judgeEvents, surfaceOf } from './model/surface.js'
import { TASK_EVENT_TYPE, validateEvent } from './model/index.js'

// The agent hands out session views; appendPluginRecord insists on the host's
// Session instance, resolved through the sessions service when available.
let resolveHostSession = (session) => session

export function setSessionResolver(resolver) {
  resolveHostSession = resolver
}

// The surface model is folded from the whole log once per log revision.
const surfaces = new WeakMap()

function surfaceFor(session) {
  const seq = session.seq
  const cached = surfaces.get(session)
  if (cached !== undefined && cached.seq === seq) return cached.surface
  const surface = surfaceOf(session.snapshotEvents())
  // The host's own fold is authoritative for what is on the surface.
  if (Array.isArray(session.surface?.nodes)) surface.nodes = [...session.surface.nodes]
  surfaces.set(session, { seq, surface })
  return surface
}

function allEvents(session) {
  if (session === undefined || typeof session.snapshotEvents !== 'function') return []
  const out = []
  for (const event of session.snapshotEvents()) {
    const record = pluginRecordOf(event)
    // The seq lets readers place a record (e.g. sidebar changes since an injection).
    if (record !== undefined && record.type === TASK_EVENT_TYPE) out.push({ seq: event.seq, ...record.data })
  }
  return out
}

/**
 * Every taskline event whose turn is still in force, in log order. An event
 * from a turn that was undone (a rewind, a truncation) is left out: it is
 * not in the tree, the injection or the ledger until its turn is back.
 */
export function readEvents(session) {
  return judgeEvents(allEvents(session), surfaceFor(session)).effective
}

/** Fold records whose summary the model can no longer see (see model/surface.js). */
export function readUndoneFolds(session) {
  return judgeEvents(allEvents(session), surfaceFor(session)).undoneFolds
}

/** Validate and append one taskline event (log-only; never enters the surface). */
export function appendEvent(session, event) {
  validateEvent(event)
  try {
    appendPluginRecord(resolveHostSession(session), TASK_EVENT_TYPE, event)
  } catch (error) {
    if (String(error?.message ?? '').includes('instance of class Session')) {
      throw new Error('taskline: the plugin resolved a different @deepseek-ai/dsh-session than the host; reinstall the bundle so the peer resolves to the host copy')
    }
    throw error
  }
  return event
}
