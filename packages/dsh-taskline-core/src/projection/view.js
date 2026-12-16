/**
 * Pure wire view for the taskline session projection.
 *
 * Keeps the raw events as projection state and derives everything the client
 * sees. A malformed log never takes the panel down: rejected records surface as
 * `issues` (the tree still renders), a non-replayable log as `error`.
 */
import { foldTaskEvents, translateLegacyEvent } from '../model/index.js'
import { REQUEST_ACTIONS } from '../model/events.js'
import { requestable } from '../model/rules.js'

const EMPTY = Object.freeze({ openRootId: null, tasks: [], folds: [], recalls: [], nudges: [], prunes: [], ccrs: [], requests: [], issues: [], error: null })

function taskView(task, distilled = undefined, sizeTokens = null) {
  return {
    id: task.id,
    // The Timeline task id this taskline number was derived from (0.3.0): the
    // enhanced Timeline panel keys its fold badges by it. Absent for
    // taskline's own records (legacy sessions, gaps).
    timelineId: task.timelineId ?? null,
    parentTaskId: task.parentTaskId,
    title: task.title,
    description: task.description ?? '',
    status: task.status,
    done: Array.isArray(task.done) ? [task.done[0], task.done[1]] : null,
    note: task.note ?? '',
    details: task.details ?? '',
    inherited: task.inherited === true,
    // What the sidebar may ask for now (model/rules.js `requestable`): the panel's buttons.
    requestable: REQUEST_ACTIONS.filter((action) => requestable(action, task.status)),
    startSeq: task.start.anchorSeq,
    endSeq: task.end === undefined ? null : task.end.anchorSeq,
    // Every [start, end] the task owned; a reopened task has several.
    segments: (Array.isArray(task.segments) ? task.segments : [{ start: task.start, end: task.end }]).map((segment) => ({
      startSeq: segment.start.anchorSeq,
      endSeq: segment.end === undefined ? null : segment.end.anchorSeq,
    })),
    foldState: task.foldState ?? 'none',
    // The subtasks a split created (ADR 0021): the fold page names them.
    splitInto: Array.isArray(task.splitInto) ? [...task.splitInto] : [],
    distilledInto: distilled === undefined ? null : distilled.get(task.id) ?? null,
    foldedRanges: (task.foldedRanges ?? []).map((range) => ({ unitId: range.unitId, fromSeq: range.fromSeq, toSeq: range.toSeq })),
    sizeTokens,
  }
}

/**
 * Estimated tokens of a never-folded task that are still on the surface: the
 * rows of its segments that survived (nothing replaced yet). Null when any
 * part of the task was folded — the fold record carries before/after then.
 */
function unfoldedSizeOf(task, surface, sizes) {
  if ((task.foldState ?? 'none') !== 'none' || sizes === null || sizes === undefined) return null
  const nodes = Array.isArray(surface?.nodes) ? surface.nodes : []
  const segments = Array.isArray(task.segments) && task.segments.length > 0 ? task.segments : [{ start: task.start, end: task.end }]
  let total = 0
  let any = false
  for (const seq of nodes) {
    const size = sizes[String(seq)]
    if (!Number.isFinite(size) || size <= 0) continue
    for (const segment of segments) {
      const from = segment.start?.anchorSeq
      const to = segment.end?.anchorSeq
      if (!Number.isFinite(from) || seq < from) continue
      if (Number.isFinite(to) && seq > to) continue
      total += size
      any = true
      break
    }
  }
  return any ? total : 0
}
/**
 * Rows for compactions this plugin did not run — DSH's own, while it is disabled or
 * when a harness compacts without us. Shape matches a fold record so the page renders
 * it, with `by: 'external'` and `counted: false` so no saving is attributed to us.
 */
function externalRows(external) {
  if (!Array.isArray(external)) return []
  return external.map((checkpoint) => ({
    unitId: `external-${checkpoint.seq}`,
    kind: 'external',
    taskId: null,
    title: '',
    fromSeq: checkpoint.fromSeq ?? checkpoint.seq,
    toSeq: checkpoint.toSeq ?? checkpoint.seq,
    by: 'external',
    tokens: 0,
    afterTokens: null,
    // Fields the schema requires of every row: the row is not ours, so it
    // carries the base tier and no re-bill of its own.
    rebilled: null,
    summary: '',
    atSeq: checkpoint.seq,
    counted: false,
    tier: 1,
  }))
}
/** Build the client wire value from the raw projected events; `rebills` maps a fold's event seq to what it re-billed (null while unknown); `ledger` is the session's cache ledger. */
export function tasklineWire(events, rebills = new Map(), surface, ledger, external = [], sizes = null) {
  if (!Array.isArray(events) || events.length === 0 || events.every((event) => translateLegacyEvent(event) === null)) return { ...EMPTY }
  try {
    const tree = foldTaskEvents(events, { surface })
    // Distillation map: a tier-2+ record covers the checkpoints its span replaced;
    // a task whose own fold record lies inside was distilled into it.
    const distilled = new Map()
    for (const fold of tree.folds) {
      const tier = Math.round(fold.tier ?? 1)
      if (tier < 2) continue
      const ends = (fold.units ?? []).flatMap((unit) => [unit.fromSeq, unit.toSeq])
      const lo = Math.min(...ends, fold.fromSeq, fold.toSeq)
      const hi = Math.max(...ends, fold.fromSeq, fold.toSeq)
      for (const other of tree.folds) {
        if (other === fold || other.taskId === null || other.taskId === undefined) continue
        if (other.atSeq >= lo && other.atSeq <= hi) distilled.set(other.taskId, fold.unitId)
      }
    }
    return {
      openRootId: tree.openRootId,
      tasks: tree.order.map((id) => {
        const task = tree.tasks.get(id)
        return taskView(task, distilled, unfoldedSizeOf(task, surface, sizes))
      }),
      // Bounded, but high enough that the panel's filter and paging do the trimming.
      // `external` rows are DSH's own compactions: shown so the page accounts for the
      // context actually spent, marked uncounted so the savings ledger stays ours.
      folds: [...tree.folds, ...externalRows(external)]
        .sort((left, right) => left.atSeq - right.atSeq)
        .slice(-200)
        .reverse()
        .map((fold) => ({ ...fold, rebilled: rebills.get(fold.atSeq) ?? null })),
      recalls: tree.recalls.slice(-200).reverse(),
      nudges: tree.nudges.slice(-10).reverse(),
      prunes: tree.prunes.slice(-200).reverse(),
      ccrs: (tree.ccrs ?? []).slice(-200).reverse(),
      requests: (tree.requests ?? []).slice(-20).reverse(),
      // Records the rules rejected while replaying: shown as a notice, the tree still renders.
      issues: tree.issues.slice(-10).reverse(),
      error: null,
      ...(ledger === undefined || ledger === null ? {} : { ledger }),
    }
  } catch (error) {
    return { ...EMPTY, error: describeError(error) }
  }
}

/** A thrown value as one readable line; never '[object Object]'. */
export function describeError(error) {
  if (error === undefined || error === null) return String(error)
  if (typeof error === 'string') return error
  const message = error.message ?? error.code
  if (typeof message === 'string' && message !== '') return message
  try {
    return JSON.stringify(error)
  } catch {
    return String(error)
  }
}
