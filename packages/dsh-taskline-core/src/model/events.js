/**
 * Taskline event vocabulary and validation.
 *
 * Every fact about tasks is an appended event; the tree is always folded from
 * the log. v0.1 events (rename / complete / compact / partial-compact) were
 * never released and are ignored rather than migrated.
 */

export const TASK_EVENT_TYPE = 'plugin:taskline/event'

/** The message projection's record (engine host/release.js): which summaries of one `compress` call stand as checkpoints now. */
export const RELEASE_TYPE = 'plugin:taskline/release'

export const OPEN_STATUSES = Object.freeze(['pending', 'active', 'paused', 'blocked'])
export const CLOSED_STATUSES = Object.freeze(['done', 'retired'])
export const LEGACY_OPS = Object.freeze(new Set(['rename', 'complete', 'compact', 'partial-compact']))

const OPS = new Set(['create', 'patch', 'close', 'reopen', 'split', 'gap-split', 'fork', 'fold', 'recall', 'nudge', 'nudge-defer', 'prune', 'ccr', 'request', 'request-delivery'])
const TASK_ID = /^t-\d+(?:\.\d+)*$/
/** What the sidebar may ask the model to do to a task at its next safe checkpoint. */
export const REQUEST_ACTIONS = Object.freeze(['pause', 'resume', 'start', 'done', 'blocked', 'retire', 'reopen'])
// `task-partial` is legacy: ADR 0021 stopped producing it, but old logs still
// contain folds over it and refusing those would hide a session's folded history.
const UNIT_KINDS = new Set(['task', 'task-partial', 'task-segment', 'gap', 'summary-group', 'tool-result', 'forced-span'])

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
    case 'split': {
      if (!isTaskId(event.parentId)) throw new TypeError(`invalid split parentId: ${String(event.parentId)}`)
      if (!Array.isArray(event.parts) || event.parts.length < 2) throw new TypeError('split.parts needs at least two parts')
      if (event.parts.length > 16) throw new TypeError('split holds at most 16 parts')
      for (const part of event.parts) {
        if (part === null || typeof part !== 'object') throw new TypeError('split.parts entries must be objects')
        if (typeof part.title !== 'string' || part.title.length === 0) throw new TypeError('split part title is required')
        if (!Number.isFinite(part.fromSeq) || !Number.isFinite(part.toSeq)) throw new TypeError('split part needs finite fromSeq and toSeq')
        if (part.chars !== undefined && !Number.isFinite(part.chars)) throw new TypeError('split part chars must be a number')
      }
      if (event.newParentStart !== undefined) assertBoundary(event.newParentStart, 'split.newParentStart')
      break
    }
    // A gap is unattributed conversation: it may be divided too (ADR 0021),
    // but the parts stay gaps — no task is invented for them.
    case 'gap-split': {
      if (!Number.isFinite(event.gapFromSeq) || !Number.isFinite(event.gapToSeq)) throw new TypeError('gap-split needs finite gapFromSeq and gapToSeq')
      if (event.gapToSeq < event.gapFromSeq) throw new TypeError('gap-split gap ends before it starts')
      if (!Array.isArray(event.parts) || event.parts.length < 2) throw new TypeError('gap-split.parts needs at least two parts')
      if (event.parts.length > 16) throw new TypeError('gap-split holds at most 16 parts')
      // Surface seqs are not consecutive: a message and the tool result it
      // carries differ by more than one, while any node between them is not on
      // the surface. "Contiguous" therefore means: starts where the gap starts,
      // never overlaps the previous part, and ends where the gap ends.
      if (event.parts[0].fromSeq !== event.gapFromSeq) throw new TypeError('gap-split parts must be contiguous and cover the gap in order')
      let previousTo = event.gapFromSeq
      for (const part of event.parts) {
        if (part === null || typeof part !== 'object') throw new TypeError('gap-split.parts entries must be objects')
        if (typeof part.title !== 'string' || part.title.length === 0) throw new TypeError('gap-split part title is required')
        if (!Number.isFinite(part.fromSeq) || !Number.isFinite(part.toSeq)) throw new TypeError('gap-split part needs finite fromSeq and toSeq')
        if (part.fromSeq <= (previousTo === event.gapFromSeq ? event.gapFromSeq - 1 : previousTo)) throw new TypeError('gap-split parts must be contiguous and cover the gap in order')
        if (part.toSeq < part.fromSeq) throw new TypeError('gap-split part ends before it starts')
        previousTo = part.toSeq
      }
      if (previousTo !== event.gapToSeq) throw new TypeError('gap-split parts must end at the gap end')
      break
    }
    case 'create': {
      const task = event.task
      if (task === null || typeof task !== 'object') throw new TypeError('create.task is required')
      if (!isTaskId(task.id)) throw new TypeError(`invalid task id: ${String(task.id)}`)
      if (typeof task.title !== 'string' || task.title.length === 0) throw new TypeError('task title is required')
      if (task.parentTaskId !== null && task.parentTaskId !== undefined && !isTaskId(task.parentTaskId)) {
        throw new TypeError(`invalid parentTaskId: ${String(task.parentTaskId)}`)
      }
      assertBoundary(task.start, 'task start')
      // A task created with an end is a claim over an existing range (ADR 0021):
      // it is created closed, and only closed.
      if (task.end !== undefined) {
        assertBoundary(task.end, 'task end')
        if (!isClosedStatus(task.status)) throw new TypeError('a task created with an end must be closed (status done or retired)')
        return
      }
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
    case 'request':
      // A pause or continue the user asked for from the sidebar: the model applies
      // it at its next safe checkpoint (ADR 0011), the way Timeline's work
      // controls do.
      if (!isTaskId(event.id)) throw new TypeError(`invalid request id: ${String(event.id)}`)
      if (!REQUEST_ACTIONS.includes(event.action)) throw new TypeError(`invalid request action: ${String(event.action)}`)
      if (!Number.isFinite(event.atSeq)) throw new TypeError('request.atSeq is required')
      if (typeof event.text !== 'string' || event.text.length === 0) throw new TypeError('request.text is required')
      // Wall-clock time, for the confirmation window that keeps a waiting request from being sent twice.
      if (event.at !== undefined && !Number.isFinite(event.at)) throw new TypeError('request.at must be a number')
      return
    case 'request-delivery':
      // Whether the request reached the model: steering or a turn was accepted.
      if (!Number.isFinite(event.requestAt)) throw new TypeError('request-delivery.requestAt is required')
      if (event.delivery !== 'accepted' && event.delivery !== 'unknown') throw new TypeError('request-delivery.delivery must be accepted or unknown')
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
