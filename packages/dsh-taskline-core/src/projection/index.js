/**
 * Session projection for taskline: folds taskline plugin records into the
 * client-visible tree (`useProjection('taskline')` on the client).
 */
import { z } from 'zod'

import { TASK_EVENT_TYPE } from '../model/index.js'
import { applySurfaceEvent, emptySurface, judgeEvents } from '../model/surface.js'
import { tasklineWire } from './view.js'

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
  startSeq: z.number(),
  endSeq: z.number().nullable(),
  foldState: z.string(),
  foldedRanges: z.array(rangeSchema),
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
  summary: z.string(),
  atSeq: z.number(),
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

const wireSchema = z.object({
  openRootId: z.string().nullable(),
  tasks: z.array(taskSchema),
  folds: z.array(foldSchema),
  recalls: z.array(recallSchema),
  nudges: z.array(nudgeSchema),
  issues: z.array(z.object({ op: z.string(), id: z.string().nullable(), message: z.string() })),
  error: z.string().nullable(),
})

/** The surface model the projection folds from the log, mirroring the host's own fold. */
const surfaceSchema = z.object({
  nodes: z.array(z.number()),
  order: z.array(z.number()),
  shadow: z.record(z.string(), z.number()),
  meta: z.record(z.string(), z.object({ type: z.string(), sourceKind: z.string().optional(), compactionId: z.string().optional(), shadowed: z.number() })),
})

const stateSchema = z.object({ events: z.array(z.unknown()), surface: surfaceSchema })
/**
 * The wire value for the events still in force. The drive publishes only when
 * the raw view changes by Object.is, so an unchanged event list must return
 * the very same object: values are memoized by the list of effective seqs.
 */
const viewValues = new Map()

function effectiveView(state) {
  const effective = judgeEvents(state.events, state.surface).effective
  const key = effective.map((event) => event.seq).join(',')
  const known = viewValues.get(key)
  if (known !== undefined) return known
  const value = tasklineWire(effective)
  if (viewValues.size > 64) viewValues.delete(viewValues.keys().next().value)
  viewValues.set(key, value)
  return value
}

/** Build the projection definition registered by the host half. */
export function tasklineProjection() {
  return {
    key: TASKLINE_PROJECTION,
    stateSchema,
    // Bumped when the replay changes so cached projections are recomputed.
    stateVersion: 5,
    init: () => ({ events: [], surface: emptySurface() }),
    apply(state, event) {
      // Every session event moves the surface model; a turn that was undone
      // (another plugin's rewind, a truncation) takes its task state with it.
      const touched = applySurfaceEvent(state.surface, event) !== null
      if (event.type !== TASK_EVENT_TYPE) return touched ? { ...state } : state
      return { events: [...state.events, { seq: event.seq, ...event.data }], surface: state.surface }
    },
    wire: {
      viewSchema: wireSchema,
      view: (state) => effectiveView(state),
    },
  }
}
