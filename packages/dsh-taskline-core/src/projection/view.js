/**
 * Pure wire view for the taskline session projection.
 *
 * Keeps the raw events as projection state and derives everything the client
 * sees. A malformed log never takes the panel down: rejected records surface as
 * `issues` (the tree still renders), a non-replayable log as `error`.
 */
import { foldTaskEvents, translateLegacyEvent } from '../model/index.js'

const EMPTY = Object.freeze({ openRootId: null, tasks: [], folds: [], recalls: [], nudges: [], issues: [], error: null })

function taskView(task) {
  return {
    id: task.id,
    parentTaskId: task.parentTaskId,
    title: task.title,
    description: task.description ?? '',
    status: task.status,
    done: Array.isArray(task.done) ? [task.done[0], task.done[1]] : null,
    note: task.note ?? '',
    details: task.details ?? '',
    inherited: task.inherited === true,
    startSeq: task.start.anchorSeq,
    endSeq: task.end === undefined ? null : task.end.anchorSeq,
    // Every [start, end] the task owned; a reopened task has several.
    segments: (Array.isArray(task.segments) ? task.segments : [{ start: task.start, end: task.end }]).map((segment) => ({
      startSeq: segment.start.anchorSeq,
      endSeq: segment.end === undefined ? null : segment.end.anchorSeq,
    })),
    foldState: task.foldState ?? 'none',
    foldedRanges: (task.foldedRanges ?? []).map((range) => ({ unitId: range.unitId, fromSeq: range.fromSeq, toSeq: range.toSeq })),
  }
}

/** Build the client wire value from the raw projected events. */
export function tasklineWire(events) {
  if (!Array.isArray(events) || events.length === 0 || events.every((event) => translateLegacyEvent(event) === null)) return { ...EMPTY }
  try {
    const tree = foldTaskEvents(events)
    return {
      openRootId: tree.openRootId,
      tasks: tree.order.map((id) => taskView(tree.tasks.get(id))),
      // Bounded, but high enough that the panel's filter and paging do the trimming.
      folds: tree.folds.slice(-200).reverse(),
      recalls: tree.recalls.slice(-200).reverse(),
      nudges: tree.nudges.slice(-10).reverse(),
      // Records the rules rejected while replaying: shown as a notice, the tree still renders.
      issues: tree.issues.slice(-10).reverse(),
      error: null,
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
