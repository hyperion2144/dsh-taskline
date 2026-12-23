/**
 * Taskline plugin records: the only way task facts reach the session log.
 */
// The peer is always present in a host; unit tests and plain Node run without it,
// so the import is guarded and the record functions are handed in instead.
let appendPluginRecord
let pluginRecordOf
// Resolved lazily at first use: a top-level await turns this module async, and
// the host loader then runs `apply` before the graph finishes initializing —
// every imported binding (texts, buildTree, …) is still unset and blows up as
// ReferenceError (isolated host, 2026-12-17).
let sessionStoreReady
function sessionStore() {
  if (sessionStoreReady === undefined) {
    sessionStoreReady = import('@deepseek-ai/dsh-session-store').then((m) => {
      ; ({ appendPluginRecord, pluginRecordOf } = m)
    }).catch(() => {
      // Without the host package, records are read and written through functions a
      // caller injects (tests, headless runs): `setRecordReader`.
    })
  }
  return sessionStoreReady
}
sessionStore()

import { judgeEvents, judgeRecords, surfaceOf } from './model/surface.js'
import { RELEASE_TYPE, TASK_EVENT_TYPE, validateEvent } from './model/index.js'

import { foldTaskEvents } from './model/fold.js'
import { foldStateOf } from './model/fold.js'
// Timeline's adapter registers its readers here instead of records importing
// them back: the pair formed a module cycle (records ↔ timeline), and the host
// loader resolves cycles with snapshot bindings — `texts` was still unset when
// `createTaskTools` ran (isolated host, 2026-12-17). Sessions without the
// registration read as Timeline-less, which is exactly the degraded mode.
let timelineLog = null
let timelineTasks = null
export function setTimelineSource({ logOf, tasksOf }) {
  timelineLog = logOf
  timelineTasks = tasksOf
}
// The agent hands out session views; appendPluginRecord commits through a
// private method of the host's Session class, so the host instance is resolved
// through the sessions service when available.
let resolveHostSession = (session) => session

export function setSessionResolver(resolver) {
  resolveHostSession = resolver
}

// The host's own reader (`pluginRecordOf` in @deepseek-ai/dsh-session-store): an
// ignorable event whose type follows the plugin-record grammar. Without the host
// package the same rule reads the log, so `readEvents` and `buildTree` work in
// plain Node instead of failing on an undefined import.
const PLUGIN_RECORD_TYPE = /^plugin:[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*$/u
const builtinRecordReader = (event) => event?.ignorable === true && PLUGIN_RECORD_TYPE.test(String(event?.type)) ? { type: event.type, seq: event.seq, time: event.time, data: event.data } : undefined
// The host's reader when its package is here, the built-in rule otherwise.
let recordReader = pluginRecordOf ?? builtinRecordReader

/** Read records with the host's reader (or a test's); null returns to the built-in rule. */
export function setRecordReader(reader) {
  recordReader = typeof reader === 'function' ? reader : builtinRecordReader
}
/** The active reader (host's or injected): the Timeline adapter reads through the same rule. */
export function recordReaderOf() {
  return recordReader
}

// The surface model is folded from the whole log once per log revision.
const surfaces = new WeakMap()

export function surfaceFor(session) {
  const seq = session.seq
  const cached = surfaces.get(session)
  if (cached !== undefined && cached.seq === seq) return cached.surface
  const surface = surfaceOf(session.snapshotEvents())
  // The host's own fold is authoritative for what is on the surface, but only
  // when it agrees with the log-derived order: adopting node ids that `order`
  // does not contain leaves nodes and order out of step, and turnStatus then
  // judges every event 'void' — the session reads as taskless (no list, no dock).
  if (Array.isArray(session.surface?.nodes)) {
    const nodes = [...session.surface.nodes]
    const known = new Set(surface.order)
    if (nodes.every((node) => known.has(node))) surface.nodes = nodes
  }
  surfaces.set(session, { seq, surface })
  return surface
}

function allEvents(session) {
  if (session === undefined) return []
  // DSH 0.3: `readEvents`/`readonlyView` are the stable reads and the Session's
  // own `snapshotEvents` is a transitional one that may hold only the loaded
  // window — past tasks then read as missing. Prefer the data's read-only view
  // (the same object on every call, seeing later appends) and fall back on 0.2.
  const source = typeof session.readonlyView === 'function' ? session.readonlyView() : session
  if (typeof source?.snapshotEvents !== 'function') return []
  const out = []
  for (const event of source.snapshotEvents()) {
    const record = recordReader(event)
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
  // Records are durable metadata: a compaction keeps them, a rewind removes them
  // (see `judgeRecords`). DSH 0.3 compacts on its own again, so judging records
  // with `turnStatus` dropped every task from folded history.
  return judgeRecords(allEvents(session), surfaceFor(session))
}

/**
 * The task tree for a session. 0.3 moved projection state into SessionData and
 * changed the host surface's node identity: judging the log against that surface
 * can discard every task (empty list, no dock). When it would hide the whole
 * history, fall back to the log order — the events themselves are authoritative.
 */
// Rebuilding the tree folds every record in the session, which is seconds of work on a
// long one, and a single tool call asks for it several times. Keep the last answer per
// session and drop it as soon as a new record lands (the last seq changes).
const trees = new WeakMap()

/** Highest root number already in use by taskline's own records; timeline ids continue past it. */
function maxRootOf(tree) {
  let max = 0
  for (const id of tree.order) {
    if (tree.tasks.get(id)?.parentTaskId !== null) continue
    const match = /^t-(\d+)/.exec(id)
    if (match !== null) max = Math.max(max, Number(match[1]))
  }
  return max
}

export function buildTree(session) {
  const events = readEvents(session)
  // The version also moves when Timeline records land: their count changes
  // even while no taskline event does.
  const lastSeq = events.length === 0 ? 0 : Number(events[events.length - 1].seq) || events.length
  const version = `${lastSeq}|${timelineLog?.(session)?.records.length ?? 0}`
  const cached = trees.get(session)
  if (cached !== undefined && cached.version === version) return cached.tree
  const surface = surfaceFor(session)
  let tree = foldTaskEvents(events, { surface })
  if (tree.tasks.size === 0 && events.length > 0) tree = foldTaskEvents(events)
  // Timeline is the task source when it has records (0.3.0): merge its derived
  // tree beside the engine's own records so folds, recalls and nudges keep
  // landing on their units. Sessions without any Timeline record are untouched.
  const derived = timelineTasks?.(session, { baseRoot: maxRootOf(tree) }) ?? null
  if (derived !== null) {
    for (const [id, task] of derived.tasks) {
      if (tree.tasks.has(id)) continue
      task.foldState = foldStateOf(task, surface, tree.replaced)
      tree.tasks.set(id, task)
      tree.order.push(id)
    }
    if (derived.openRootId !== null) tree.openRootId = derived.openRootId
  }
  trees.set(session, { version, tree })
  return tree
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
    // A session view that is not the host's class instance fails on the private
    // member (or, on older hosts, on the instance check).
    const message = String(error?.message ?? '')
    if (message.includes('instance of class Session') || message.includes('private member') || message.includes('is not a function')) {
      throw new Error('taskline: the plugin resolved a different @deepseek-ai/dsh-session-store than the host; reinstall the bundle so the peer resolves to the host copy')
    }
    throw error
  }
  return event
}

/**
 * Record that the listed units' summaries of one `compress` call are folded:
 * the projection then shows `[folded]` in place of each inside the call.
 */
export function appendRelease(session, data) {
  return appendPluginRecord(resolveHostSession(session), RELEASE_TYPE, data)
}
