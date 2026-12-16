/**
 * Taskline event vocabulary and validation.
 *
 * 0.3.0: tasks live in Timeline, so the only taskline events are the folding
 * engine's own records (fold / recall / nudge / nudge-defer / prune / ccr).
 * The task-model ops of 0.2 (create / patch / close / …) are gone; old logs
 * that carry them fold as unattributed gaps (ADR timeline §6.7).
 */

export const TASK_EVENT_TYPE = 'plugin:taskline/event'

/** The message projection's record (engine host/release.js): which summaries of one `compress` call stand as checkpoints now. */
export const RELEASE_TYPE = 'plugin:taskline/release'

export const OPEN_STATUSES = Object.freeze(['pending', 'active', 'paused', 'blocked'])
export const CLOSED_STATUSES = Object.freeze(['done', 'retired'])

const OPS = new Set(['fold', 'recall', 'nudge', 'nudge-defer', 'prune', 'ccr'])
const TASK_ID = /^t-\d+(?:\.\d+)*$/
// contain folds over it and refusing those would hide a session's folded history.
const UNIT_KINDS = new Set(['task', 'task-partial', 'task-segment', 'gap', 'summary-group', 'tool-result', 'forced-span'])


export function isOpenStatus(status) {
  return OPEN_STATUSES.includes(status)
}

export function isTaskId(value) {
  return typeof value === 'string' && TASK_ID.test(value)
}


/** Throw a readable error for a malformed taskline event. */
export function validateEvent(event) {
  if (event === null || typeof event !== 'object' || Array.isArray(event)) {
    throw new TypeError('taskline event must be an object')
  }
  if (!OPS.has(event.op)) throw new TypeError(`unknown taskline op: ${String(event.op)}`)
  // Who wrote it: the model's tool or the user's sidebar; readers use it for change notes.
  if (event.source !== undefined && typeof event.source !== 'string') throw new TypeError('event source must be a string')
  switch (event.op) {
    case 'fold': {
      const unit = event.unit
      if (Array.isArray(event.units)) {
        // A batch: one transaction covered several contiguous units.
        if (event.units.length === 0) throw new TypeError('fold.units needs at least one unit')
        for (const entry of event.units) validateEvent({ ...event, units: undefined, unit: entry })
        return
      }
      if (unit === null || typeof unit !== 'object') throw new TypeError('fold.unit is required')
      if (typeof unit.id !== 'string' || unit.id.length === 0) throw new TypeError('fold.unit.id is required')
      if (!UNIT_KINDS.has(unit.kind)) throw new TypeError(`invalid unit kind: ${String(unit.kind)}`)
      // A unit's two ends are surface positions, not an interval of seq numbers:
      // seqs do not ascend along the surface, so fromSeq may exceed toSeq.
      if (!Number.isFinite(unit.fromSeq) || !Number.isFinite(unit.toSeq)) {
        throw new TypeError('fold.unit needs finite fromSeq and toSeq')
      }
      if (unit.taskId !== undefined && !isTaskId(unit.taskId)) throw new TypeError(`invalid unit taskId: ${String(unit.taskId)}`)
      if (unit.title !== undefined && typeof unit.title !== 'string') throw new TypeError('unit title must be a string')
      if (unit.afterTokens !== undefined && !Number.isFinite(unit.afterTokens)) throw new TypeError('unit afterTokens must be a number')
      if (unit.summary !== undefined && typeof unit.summary !== 'string') throw new TypeError('unit summary must be a string')
      if (unit.tokens !== undefined && !Number.isFinite(unit.tokens)) throw new TypeError('unit tokens must be a number')
      if (unit.by !== undefined && unit.by !== 'model' && unit.by !== 'engine') throw new TypeError('unit by must be model or engine')
      if (event.by !== 'model' && event.by !== 'engine') throw new TypeError('fold.by must be model or engine')
      // A section the engine cut short because no summary of the unit came out smaller (the forced fold).
      if (unit.truncated !== undefined && typeof unit.truncated !== 'boolean') throw new TypeError('unit truncated must be a boolean')
      if (!Number.isFinite(event.atSeq)) throw new TypeError('fold.atSeq is required')
      // Optional: surface seqs inside the replaced range that no unit covers.
      if (event.loose !== undefined) {
        if (!Array.isArray(event.loose) || event.loose.some((seq) => !Number.isFinite(seq))) throw new TypeError('fold.loose must be an array of seqs')
      }
      // Optional: the whole replaced range when it was wider than the units.
      if (event.span !== undefined) {
        if (event.span === null || typeof event.span !== 'object'
          || !Number.isFinite(event.span.fromSeq) || !Number.isFinite(event.span.toSeq)) {
          throw new TypeError('fold.span needs finite fromSeq and toSeq')
        }
      }
      return
    }
    case 'recall':
      if (typeof event.unitId !== 'string' || event.unitId.length === 0) throw new TypeError('recall.unitId is required')
      if (!Number.isFinite(event.atSeq)) throw new TypeError('recall.atSeq is required')
      return
    case 'nudge':
      if (!Number.isFinite(event.atSeq)) throw new TypeError('nudge.atSeq is required')
      if (!Number.isFinite(event.pressure)) throw new TypeError('nudge.pressure is required')
      // The context total the nudge saw; absent on records from before it was kept.
      if (event.totalTokens !== undefined && !Number.isFinite(event.totalTokens)) throw new TypeError('nudge.totalTokens must be a number')
      return
    case 'nudge-defer':
      // The model answered a nudge with why it is not folding now; it counts as
      // handled without a fold (the engine's compress({ defer }) writes it).
      if (!Number.isFinite(event.atSeq)) throw new TypeError('nudge-defer.atSeq is required')
      if (typeof event.reason !== 'string' || event.reason.trim() === '') throw new TypeError('nudge-defer.reason is required')
      return
    case 'prune':
      // A tool result whose middle the engine cut out in place (the stock engine's
      // own prune); the original stays in the log for recall.
      if (!Number.isFinite(event.atSeq)) throw new TypeError('prune.atSeq is required')
      if (!Number.isFinite(event.seq)) throw new TypeError('prune.seq is required')
      if (event.taskId !== undefined && !isTaskId(event.taskId)) throw new TypeError(`invalid prune taskId: ${String(event.taskId)}`)
      if (event.before !== undefined && !Number.isFinite(event.before)) throw new TypeError('prune.before must be a number')
      if (event.after !== undefined && !Number.isFinite(event.after)) throw new TypeError('prune.after must be a number')
      return
    case 'ccr':
      // A large tool result stored on arrival (billion-context's CCR): the
      // original stays in the log, the surface shows a placeholder with a
      // retrieval pointer.
      if (!Number.isFinite(event.atSeq)) throw new TypeError('ccr.atSeq is required')
      if (!Number.isFinite(event.seq)) throw new TypeError('ccr.seq is required')
      if (event.taskId !== undefined && !isTaskId(event.taskId)) throw new TypeError(`invalid ccr taskId: ${String(event.taskId)}`)
      if (event.chars !== undefined && !Number.isFinite(event.chars)) throw new TypeError('ccr.chars must be a number')
      return
  }
}


/** Planned is open but not started: it owns no span and does not block another root. */
export function isStartedStatus(status) {
  return status === 'active' || status === 'paused' || status === 'blocked'
}
