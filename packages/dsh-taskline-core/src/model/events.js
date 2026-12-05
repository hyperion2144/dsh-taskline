/**
 * Taskline event vocabulary and validation.
 *
 * Every fact about tasks is an appended event; the tree is always folded from
 * the log. v0.1 events (rename / complete / compact / partial-compact) were
 * never released and are ignored rather than migrated.
 */

export const TASK_EVENT_TYPE = 'plugin:taskline/event'

export const OPEN_STATUSES = Object.freeze(['pending', 'active', 'paused', 'blocked'])
export const CLOSED_STATUSES = Object.freeze(['done', 'retired'])
export const LEGACY_OPS = Object.freeze(new Set(['rename', 'complete', 'compact', 'partial-compact']))

const TASK_ID = /^t-\d+(?:\.\d+)*$/
const OPS = new Set(['create', 'patch', 'close', 'reopen', 'fork', 'fold', 'recall', 'nudge'])
const UNIT_KINDS = new Set(['task', 'task-segment', 'task-partial', 'gap', 'summary-group', 'tool-result'])

/** A rule violation the caller can present as-is (never a crash). */
export class TaskRuleError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'TaskRuleError'
    this.code = code
  }
}

export function isOpenStatus(status) {
  return OPEN_STATUSES.includes(status)
}

export function isClosedStatus(status) {
  return CLOSED_STATUSES.includes(status)
}

export function isTaskId(value) {
  return typeof value === 'string' && TASK_ID.test(value)
}

/** Depth of a task id: root = 0, t-1.1 = 1. */
export function depthOfId(id) {
  const match = /^t-\d+((?:\.\d+)*)$/.exec(id)
  if (!match) throw new TypeError(`invalid task id: ${String(id)}`)
  return match[1] === '' ? 0 : match[1].split('.').length - 1
}

function assertBoundary(boundary, label) {
  if (boundary === null || typeof boundary !== 'object') throw new TypeError(`${label} boundary is required`)
  if (!Number.isFinite(boundary.atSeq) || !Number.isFinite(boundary.anchorSeq)) {
    throw new TypeError(`${label} boundary needs atSeq and anchorSeq`)
  }
}

function assertDone(done) {
  if (!Array.isArray(done) || done.length !== 2) throw new TypeError('done must be [completed, total]')
  const [completed, total] = done
  if (!Number.isInteger(completed) || !Number.isInteger(total)) throw new TypeError('done entries must be integers')
  if (total <= 0 || completed < 0 || completed > total) throw new TypeError('done needs 0 <= completed <= total and total > 0')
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
    case 'create': {
      const task = event.task
      if (task === null || typeof task !== 'object') throw new TypeError('create.task is required')
      if (!isTaskId(task.id)) throw new TypeError(`invalid task id: ${String(task.id)}`)
      if (typeof task.title !== 'string' || task.title.length === 0) throw new TypeError('task title is required')
      if (task.parentTaskId !== null && task.parentTaskId !== undefined && !isTaskId(task.parentTaskId)) {
        throw new TypeError(`invalid parentTaskId: ${String(task.parentTaskId)}`)
      }
      assertBoundary(task.start, 'task start')
      // A task is created started unless it is planned; a create never closes.
      if (task.status !== undefined && task.status !== 'pending') throw new TypeError('create status may only be pending (planned)')
      return
    }
    case 'patch': {
      if (!isTaskId(event.id)) throw new TypeError(`invalid task id: ${String(event.id)}`)
      if (!Number.isFinite(event.atSeq)) throw new TypeError('patch.atSeq is required')
      const changes = event.changes
      if (changes === null || typeof changes !== 'object') throw new TypeError('patch.changes is required')
      if (changes.title !== undefined && (typeof changes.title !== 'string' || changes.title.length === 0)) {
        throw new TypeError('patch title must be a non-empty string')
      }
      if (changes.status !== undefined && !isOpenStatus(changes.status)) {
        throw new TypeError(`patch status must be an open status, got ${String(changes.status)}`)
      }
      if (changes.done !== undefined) assertDone(changes.done)
      if (changes.start !== undefined) assertBoundary(changes.start, 'patch start')
      return
    }
    case 'close':
      if (!isTaskId(event.id)) throw new TypeError(`invalid task id: ${String(event.id)}`)
      if (!isClosedStatus(event.status)) throw new TypeError(`close status must be done or retired, got ${String(event.status)}`)
      if (!Number.isFinite(event.atSeq)) throw new TypeError('close.atSeq is required')
      assertBoundary(event.end, 'close end')
      // A planned task that was never started owns nothing; the close says so.
      if (event.neverStarted !== undefined && typeof event.neverStarted !== 'boolean') throw new TypeError('close.neverStarted must be a boolean')
      return
    case 'reopen':
      if (!isTaskId(event.id)) throw new TypeError(`invalid task id: ${String(event.id)}`)
      if (!Number.isFinite(event.atSeq)) throw new TypeError('reopen.atSeq is required')
      return
    case 'fork':
      if (!Array.isArray(event.inheritedOpenIds) || !event.inheritedOpenIds.every(isTaskId)) {
        throw new TypeError('fork.inheritedOpenIds must be an array of task ids')
      }
      return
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
      if (!Number.isFinite(unit.fromSeq) || !Number.isFinite(unit.toSeq) || unit.fromSeq > unit.toSeq) {
        throw new TypeError('fold.unit needs fromSeq <= toSeq')
      }
      if (unit.taskId !== undefined && !isTaskId(unit.taskId)) throw new TypeError(`invalid unit taskId: ${String(unit.taskId)}`)
      if (unit.title !== undefined && typeof unit.title !== 'string') throw new TypeError('unit title must be a string')
      if (event.by !== 'model' && event.by !== 'engine') throw new TypeError('fold.by must be model or engine')
      if (!Number.isFinite(event.atSeq)) throw new TypeError('fold.atSeq is required')
      return
    }
    case 'recall':
      if (typeof event.unitId !== 'string' || event.unitId.length === 0) throw new TypeError('recall.unitId is required')
      if (!Number.isFinite(event.atSeq)) throw new TypeError('recall.atSeq is required')
      return
    case 'nudge':
      if (!Number.isFinite(event.atSeq)) throw new TypeError('nudge.atSeq is required')
      if (!Number.isFinite(event.pressure)) throw new TypeError('nudge.pressure is required')
      return
  }
}

/** A v0.1 record: written by the release that never shipped, but present in old session logs. */
export function isLegacyEvent(event) {
  return event !== null && typeof event === 'object' && LEGACY_OPS.has(event.op)
}

/**
 * Translate a v0.1 record into the v0.2 event with the same meaning, or null when
 * it has no v0.2 counterpart. Translating beats skipping: v0.1 wrote `create` in
 * the v0.2 shape, so skipping only its `complete` would leave every old task open.
 * @returns v0.2 event, or null
 */
export function translateLegacyEvent(event) {
  if (event !== null && typeof event === 'object' && event.op === 'reopen' && !Number.isFinite(event.atSeq)) {
    // A v0.1 reopen carried no seq; v0.2 requires one.
    return { ...event, atSeq: 0 }
  }
  if (!isLegacyEvent(event)) return event
  switch (event.op) {
    case 'complete': {
      const end = event.end
      if (end === undefined || typeof end !== 'object') return null
      return {
        op: 'close',
        id: event.id,
        atSeq: Number.isFinite(event.atSeq) ? event.atSeq : end.atSeq,
        status: event.outcome === 'completed' ? 'done' : 'retired',
        end,
      }
    }
    case 'rename':
      return { op: 'patch', id: event.id, atSeq: Number.isFinite(event.atSeq) ? event.atSeq : 0, changes: { title: event.title } }
    case 'reopen':
      return { op: 'reopen', id: event.id, atSeq: Number.isFinite(event.atSeq) ? event.atSeq : 0 }
    default:
      // v0.1 compaction records describe a backend that no longer exists.
      return null
  }
}

/** Planned is open but not started: it owns no span and does not block another root. */
export function isStartedStatus(status) {
  return status === 'active' || status === 'paused' || status === 'blocked'
}
