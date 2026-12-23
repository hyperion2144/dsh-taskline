/**
 * The client projection the enhanced Timeline panel reads fold records through
 * (per-task fold badges and summaries). Registered like the official Timeline's
 * own projection (`ctx.sessionProjections.register` in the host half); the
 * browser subscribes through `sessions.binding(id).session.projections.faceOf`
 * — zero HTTP, the same channel the official panel consumes.
 */
import { z } from 'zod'

export const TASKLINE_FACE = 'taskline'
const TASK_EVENT_TYPE = 'plugin:taskline/event'

/** One folded unit as the panel renders it. */
const unitSchema = z.object({
  unitId: z.string(),
  taskId: z.string().nullable(),
  title: z.string(),
  kind: z.string(),
  tokens: z.number(),
  by: z.string(),
  summary: z.string(),
})

const stateSchema = z.object({
  sessionId: z.string(),
  folds: z.array(z.object({
    atSeq: z.number(),
    by: z.string(),
    summary: z.string(),
    units: z.array(unitSchema),
  })).max(400),
})

// The client view omits sessionId (host-internal state). The wire schema must
 // match exactly what wire.view returns — restore() parses it for every cold
// session read, and a mismatch fails the whole session projection (the
// "历史加载失败 invalid_type sessionId" on pre-upgrade sessions).
const viewSchema = z.object({
  folds: z.array(z.object({
    atSeq: z.number(),
    by: z.string(),
    summary: z.string(),
    units: z.array(unitSchema),
  })).max(200),
})

const toUnit = (unit) => ({
  unitId: String(unit.id ?? ''),
  taskId: typeof unit.taskId === 'string' ? unit.taskId : null,
  title: typeof unit.title === 'string' ? unit.title : '',
  kind: String(unit.kind ?? 'task'),
  tokens: Number.isFinite(unit.tokens) ? Number(unit.tokens) : 0,
  by: unit.by === 'engine' ? 'engine' : 'model',
  summary: typeof unit.summary === 'string' ? unit.summary : '',
})

/** Build the projection definition registered by the host half. */
export function tasklineProjection() {
  return {
    key: TASKLINE_FACE,
    stateVersion: 1,
    stateSchema,
    wire: { viewSchema, view: (state) => ({ folds: state.folds.slice(-200) }), summary: false },
    init: (header) => ({ sessionId: header.id, folds: [] }),
    apply: (state, event) => {
      // Only taskline's own fold records move this face. The session stream
      // carries them as ignorable plugin records; their payload keeps the
      // taskline op under `data.op` next to `type: plugin:taskline/event`.
      if (event.type !== TASK_EVENT_TYPE) return state
      const data = event.data
      if (data === null || typeof data !== 'object') return state
      const op = data.op
      if (op !== 'fold') return state
      const raw = Array.isArray(data.units) ? data.units : (data.unit !== undefined ? [data.unit] : [])
      const units = raw.map((unit) => toUnit(unit ?? {}))
      if (units.length === 0) return state
      const entry = {
        atSeq: Number.isFinite(data.atSeq) ? Number(data.atSeq) : Number(event.seq ?? 0),
        by: data.by === 'engine' ? 'engine' : 'model',
        summary: typeof data.summary === 'string' ? data.summary : '',
        units,
      }
      const folds = [...state.folds, entry]
      return { ...state, folds: folds.length > 400 ? folds.slice(-400) : folds }
    },
  }
}
