/**
 * Session projection for taskline: folds taskline plugin records into the
 * client-visible tree (`useProjection('taskline')` on the client).
 */
import { isDeepStrictEqual } from 'node:util'

import { z } from 'zod'

import { TASK_EVENT_TYPE } from '../model/index.js'
import { applySurfaceEvent, emptySurface, judgeRecords } from '../model/surface.js'
import { cacheLedger, rebilledByFold } from '../fold/cost.js'
import { tasklineWire } from './view.js'
import { messageText } from '../attribution/anchors.js'
import { estimateTokens } from '../recall/select.js'

export const TASKLINE_PROJECTION = 'taskline'
export { tasklineWire } from './view.js'

const rangeSchema = z.object({
  unitId: z.string(),
  fromSeq: z.number(),
  toSeq: z.number(),
})

const taskSchema = z.object({
  id: z.string(),
  parentTaskId: z.string().nullable(),
  title: z.string(),
  description: z.string(),
  status: z.string(),
  done: z.tuple([z.number(), z.number()]).nullable(),
  note: z.string(),
  details: z.string(),
  inherited: z.boolean(),
  requestable: z.array(z.string()),
  startSeq: z.number(),
  endSeq: z.number().nullable(),
  foldState: z.string(),
  foldedRanges: z.array(rangeSchema),
  // Estimated tokens of a never-folded task still on the surface: what a fold
  // would replace. Null once any part of the task has been folded (the fold
  // record carries its before/after).
  sizeTokens: z.number().nullable(),
  timelineId: z.string().nullable(),
  // Every [start, end] the task owned; a reopened task has several (view.js).
  segments: z.array(z.object({ startSeq: z.number(), endSeq: z.number().nullable() })),
  // The subtasks a split created (ADR 0021): the fold page names them.
  splitInto: z.array(z.string()),
  // The tier-2+ fold a task's own fold record was distilled into, when one covers it.
  distilledInto: z.string().nullable(),
})

// One unit of a fold: its own span, size, writer and section of the checkpoint.
const unitSchema = z.object({
  id: z.string(),
  kind: z.string(),
  taskId: z.string().optional(),
  title: z.string().optional(),
  fromSeq: z.number(),
  toSeq: z.number(),
  tokens: z.number().optional(),
  afterTokens: z.number().optional(),
  by: z.string().optional(),
  summary: z.string().optional(),
  truncated: z.boolean().optional(),
  // A small unit folded without a summary: its content is gone, only the record stays.
  discarded: z.boolean().optional(),
})

const foldSchema = z.object({
  unitId: z.string(),
  kind: z.string(),
  taskId: z.string().nullable(),
  title: z.string(),
  fromSeq: z.number(),
  toSeq: z.number(),
  by: z.string(),
  tokens: z.number(),
  afterTokens: z.number().nullable(),
  // Tokens the request right after the fold had to send uncached because the
  // replacement moved the prefix: the fold's cost beyond normal growth.
  rebilled: z.number().nullable(),
  span: z.object({ fromSeq: z.number(), toSeq: z.number() }).optional(),
  loose: z.array(z.number()).optional(),
  units: z.array(unitSchema).optional(),
  summary: z.string(),
  atSeq: z.number(),
  // False for a compaction this plugin did not run: shown, never counted as a saving.
  counted: z.boolean().optional(),
  // The tier the checkpoint carries: 1 for originals, one higher per distillation (the T2/T3 badge).
  tier: z.number(),
})

const recallSchema = z.object({
  unitId: z.string(),
  query: z.string().nullable(),
  chars: z.number(),
  atSeq: z.number(),
})

const nudgeSchema = z.object({
  pressure: z.number(),
  atSeq: z.number(),
})

// A tool result whose middle the engine cut out in place; the original stays in the log for recall.
const pruneSchema = z.object({
  seq: z.number(),
  taskId: z.string().nullable(),
  tool: z.string().nullable(),
  before: z.number().nullable(),
  after: z.number().nullable(),
  atSeq: z.number(),
})

// A pause or continue the sidebar asked for; `outcome` is what became of it
// (model/fold.js) and `delivery` whether it reached the model.
const requestSchema = z.object({
  id: z.string(),
  action: z.enum(['pause', 'resume', 'start', 'done', 'blocked', 'retire', 'reopen']),
  text: z.string(),
  atSeq: z.number(),
  at: z.number().optional(),
  delivery: z.enum(['pending', 'accepted', 'unknown']),
  outcome: z.enum(['pending', 'applied', 'missed', 'superseded']),
})

// The session's cache ledger (fold/cost.js `cacheLedger`).
const ledgerSchema = z.object({
  requests: z.number(),
  input: z.number(),
  cached: z.number(),
  hitRate: z.number().nullable(),
  newContent: z.number(),
  compRepay: z.number(),
  other: z.number(),
  compShare: z.number().nullable(),
})

// A large tool result stored on arrival (billion-context's CCR); the original stays in the log for recall.
const ccrSchema = z.object({
  seq: z.number(),
  taskId: z.string().nullable(),
  tool: z.string().nullable(),
  chars: z.number().nullable(),
  atSeq: z.number(),
})

const wireSchema = z.object({
  openRootId: z.string().nullable(),
  tasks: z.array(taskSchema),
  folds: z.array(foldSchema),
  recalls: z.array(recallSchema),
  nudges: z.array(nudgeSchema),
  prunes: z.array(pruneSchema),
  ccrs: z.array(ccrSchema),
  requests: z.array(requestSchema),
  issues: z.array(z.object({ op: z.string(), id: z.string().nullable(), message: z.string() })),
  error: z.string().nullable(),
  ledger: ledgerSchema.optional(),
})

/** The surface model the projection folds from the log, mirroring the host's own fold. */
const surfaceSchema = z.object({
  nodes: z.array(z.number()),
  order: z.array(z.number()),
  history: z.array(z.number()).default([]),
  shadow: z.record(z.string(), z.number()),
  meta: z.record(z.string(), z.object({ type: z.string(), sourceKind: z.string().optional(), compactionId: z.string().optional(), shadowed: z.number() })),
})

const stateSchema = z.object({
  events: z.array(z.unknown()),
  surface: surfaceSchema,
  usage: z.array(z.object({ seq: z.number(), uncached: z.number(), input: z.number().optional(), cached: z.number().optional() })).default([]),
  // Compaction checkpoints the log holds, whoever wrote them: the wire keeps the
  // ones without a taskline fold record as `external` rows.
  checkpoints: z.array(z.object({ seq: z.number(), compactionId: z.string(), fromSeq: z.number().nullable(), toSeq: z.number().nullable() })).default([]),
  // Text estimates per log seq, kept as events arrive: the wire cannot price a
  // task from plugin records alone.
  sizes: z.record(z.string(), z.number()).default({}),
})
/**
 * The checkpoint a surface event installs, when its message came from a
 * compaction. `sourceEventSeqs` names the range it replaced.
 */
function checkpointOf(event) {
  if (event === null || typeof event !== 'object' || typeof event.seq !== 'number') return null
  if (event.surfaceOp === undefined) return null
  const data = event.data
  const message = data !== null && typeof data === 'object' && data.message !== undefined && data.message !== null ? data.message : data
  const source = message?.source
  if (source?.kind !== 'compact-checkpoint' || typeof source.compactionId !== 'string') return null
  const replaced = Array.isArray(event.sourceEventSeqs) ? event.sourceEventSeqs.filter((seq) => Number.isFinite(seq)) : []
  const fromSeq = replaced.length === 0 ? null : Math.min(...replaced)
  const toSeq = replaced.length === 0 ? null : Math.max(...replaced)
  return { seq: event.seq, compactionId: source.compactionId, fromSeq, toSeq }
}
/** One request's uncached, cached and total prompt tokens, as the log records them. */
function usageOf(event) {
  const usage = event?.data?.usage
  if (event?.type !== 'assistant/message' || usage === undefined || usage === null || typeof usage !== 'object') return null
  const uncached = Number(usage.inputTokens)
  const cached = Number(usage.cacheReadTokens ?? 0)
  if (!Number.isFinite(uncached) || !Number.isFinite(cached) || uncached < 0 || cached < 0) return null
  const written = Number(usage.cacheWriteTokens ?? 0)
  // The prompt the provider cached against: everything it was sent, in any bucket.
  const input = uncached + cached + (Number.isFinite(written) && written > 0 ? written : 0)
  return { seq: event.seq, uncached, input, cached }
}
/**
 * The text estimate a node contributes to an unfolded task, or null for a row
 * that is not task content (system heads, injected context, taskline notices,
 * checkpoints). Same yardstick as the fold plan's node prices, before calibration.
 */
function nodeSizeOf(event) {
  const type = event?.type
  if (type !== 'assistant/message' && type !== 'tool/result' && type !== 'user/message') return null
  const data = event.data
  const source = data?.source ?? data?.message?.source
  const kind = source?.kind
  if (type === 'user/message') {
    // Only a human message is the task's own text; every other user row is an
    // injection (instructions, runtime context, skills, taskline notices) or a
    // compaction checkpoint.
    if (kind !== undefined && kind !== 'user') return null
  }
  if (type === 'tool/result' && kind !== undefined && kind !== 'tool') return null
  const tokens = estimateTokens(messageText(event))
  return tokens > 0 ? tokens : null
}

/**
 * The wire value for the events still in force. The drive publishes only when
 * the raw view changes by Object.is, so an unchanged view must return the very
 * same object. The key is what the view is a function of — the effective event
 * seqs, each fold's re-bill (a later request turns it from unknown into a
 * number), and the surface (fold state is read against it).
 * A new message moves the surface but changes no task's fold state, so the
 * rebuilt view is compared with the previous one and the same object is kept
 * when nothing in it changed.
 */
const viewValues = new Map()

// The surface model is mutated in place as events arrive, so the cache keeps what it compared.
const surfaceSnapshot = (surface) => ({ nodes: [...surface.nodes], history: [...(surface.history ?? [])] })
const sameSurface = (left, right) => isDeepStrictEqual(left.nodes, right.nodes) && isDeepStrictEqual(left.history, right.history)
function effectiveView(state) {
  // Records are durable metadata: a compaction keeps them, a rewind removes them
  // (`judgeRecords`). The surface still decides what is visible (`foldState`).
  const effective = judgeRecords(state.events, state.surface)
  const rebills = rebilledByFold(state.events, state.usage)
  // Compaction checkpoints the log holds without a taskline fold record: DSH's own
  // compaction. They are shown, never counted (the savings ledger stays ours).
  const ours = new Set(effective.filter((event) => event?.op === 'fold' && typeof event.compactionId === 'string').map((event) => event.compactionId))
  const external = state.checkpoints.filter((checkpoint) => !ours.has(checkpoint.compactionId))
  const externalKey = external.map((checkpoint) => checkpoint.seq).join(',')
  const key = effective.map((event) => event.seq).join(',')
  const rebillKey = [...rebills].map(([seq, value]) => `${seq}:${value === null ? '-' : value}`).join(',')
  // The ledger moves with every request, so the last request's seq is part of the key.
  const usageKey = state.usage.length === 0 ? '' : String(state.usage[state.usage.length - 1].seq)
  const known = viewValues.get(key)
  if (known !== undefined && known.rebillKey === rebillKey && known.usageKey === usageKey && known.externalKey === externalKey && sameSurface(known.surface, state.surface)) return known.value
  const ledger = cacheLedger(state.usage, effective.filter((event) => event?.op === 'fold' || event?.op === 'prune').map((event) => (Number.isFinite(event.atSeq) ? event.atSeq : event.seq)))
  const value = tasklineWire(effective, rebills, state.surface, ledger, external, state.sizes)
  // Nothing in the view changed (the surface only grew past every task): keep
  // the previous object so the drive does not publish.
  if (known !== undefined && known.rebillKey === rebillKey && known.usageKey === usageKey && known.externalKey === externalKey && isDeepStrictEqual(known.value, value)) {
    known.surface = surfaceSnapshot(state.surface)
    return known.value
  }
  if (viewValues.size > 64) viewValues.delete(viewValues.keys().next().value)
  viewValues.set(key, { rebillKey, usageKey, externalKey, surface: surfaceSnapshot(state.surface), value })
  return value
}

/** Build the projection definition registered by the host half. */
export function tasklineProjection() {
  return {
    key: TASKLINE_PROJECTION,
    stateSchema,
    // Bumped when the replay changes so cached projections are recomputed.
    stateVersion: 15,
    init: () => ({ events: [], surface: emptySurface(), usage: [], checkpoints: [], sizes: {} }),
    apply(state, event) {
      // Every session event moves the surface model; a turn that was undone
      // (another plugin's rewind, a truncation) takes its task state with it.
      const touched = applySurfaceEvent(state.surface, event) !== null
      // A compaction checkpoint we did not write: DSH compacts on its own while
      // the plugin is disabled. Kept by compactionId so the fold page can tell
      // `external` rows from ours and keep them out of our savings ledger.
      const checkpoint = checkpointOf(event)
      const checkpoints = checkpoint === null ? state.checkpoints : [...state.checkpoints, checkpoint]
      // Each request's uncached share, kept by seq: a fold's re-bill is read
      // off the first request that follows it (fold/cost.js).
      const usage = usageOf(event)
      // Node text estimates: only message rows carry a size, and a replayed
      // event keeps the size it was first given (same text, same estimate).
      const size = nodeSizeOf(event)
      const sizes = size === null ? state.sizes : (state.sizes[String(event.seq)] === undefined ? { ...state.sizes, [String(event.seq)]: size } : state.sizes)
      if (event.type !== TASK_EVENT_TYPE) {
        if (usage === null && checkpoint === null && sizes === state.sizes && !touched) return state
        return { ...state, usage: usage === null ? state.usage : [...state.usage, usage], checkpoints, sizes }
      }
      return { events: [...state.events, { seq: event.seq, ...event.data }], surface: state.surface, usage: state.usage, checkpoints, sizes }
    },
    wire: {
      viewSchema: wireSchema,
      view: (state) => effectiveView(state),
    },
  }
}
