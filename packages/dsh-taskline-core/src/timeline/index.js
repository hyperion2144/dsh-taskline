/**
 * The Timeline adapter: taskline's task tree, derived from Timeline records.
 *
 * Timeline owns the tasks (0.3.0); taskline owns attribution and folding, and
 * both read the same tree shape. This module is the seam: it turns the record
 * stream into task objects with the exact shape `foldTaskEvents` produces, so
 * `buildTree` can merge them beside the engine's own records and every
 * consumer (planner, state line, projection, tools) works unchanged.
 */

import { setTimelineSource, surfaceFor } from '../records.js'
import { judgeRecords } from '../model/surface.js'
import { eventAt, isHumanMessage, positionOf, surfaceSeqs, turnLayout } from '../attribution/anchors.js'
import { timelineLogOf } from './records.js'
import { deriveLifecycles } from './derive.js'
import { assignNumbers } from './numbering.js'
// Register with records (instead of records importing back): one-way edges,
// no module cycle (see records.js).
setTimelineSource({ logOf: timelineLogOf, tasksOf: timelineTasksOf })

/**
 * A root task starts where its turn's opening human message sits (the rule
 * `rootStartBoundary` applies at write time); the update that created it
 * happened later, inside that turn. Rewritten to the message's seq when the
 * turn is still identifiable; the update anchor otherwise.
 */
function turnOpeningSeq(session, anchorSeq) {
  const position = positionOf(session, anchorSeq, 'end')
  if (position < 0) return anchorSeq
  const { turns } = turnLayout(session)
  const turn = turns[position]
  if (turn === null || turn === undefined) return anchorSeq
  const nodes = surfaceSeqs(session)
  for (let index = 0; index <= position; index += 1) {
    if (turns[index] !== turn) continue
    if (isHumanMessage(eventAt(session, nodes[index]))) return nodes[index]
  }
  return anchorSeq
}

// Cached per session revision, like every other whole-log fold in core.
const derivations = new WeakMap()

// Whether the Timeline service is running right now. While it runs, a tree's
// snapshots stop for quiet stretches too — its active tasks stay open. Only
// the host can know it is gone, so the host injects the probe at startup;
// without one (tests, headless) Timeline counts as not running and abandoned
// trees' open segments are closed at their last observation.
let timelineLiveOf = () => false

/** The host injects its `ctx.get('timeline') !== undefined` probe here. */
export function setTimelineLive(liveOf) {
  timelineLiveOf = typeof liveOf === 'function' ? liveOf : () => false
}

/**
 * The taskline-shaped tree derived from Timeline's records, or null when the
 * session carries none (the caller keeps its own records as the source).
 * @param session the session
 * @param baseRoot highest root number already used by taskline's own records
 * @returns { tasks: Map, order: string[], openRootId: string | null } | null
 */
export function timelineTasksOf(session, { baseRoot = 0 } = {}) {
  const { records } = timelineLogOf(session)
  if (records.length === 0) return null
  const seq = session?.seq
  const cached = derivations.get(session)
  const live = timelineLiveOf()
  if (cached !== undefined && cached.seq === seq && cached.baseRoot === baseRoot && cached.live === live) return cached.result
  const effective = judgeRecords(records, surfaceFor(session))
  const folded = effective.length === 0 ? { tasks: new Map(), lastTouch: new Map() } : deriveLifecycles(effective)
  const derived = folded.tasks
  let result = null
  const timelineLive = timelineLiveOf
  if (derived.size > 0) {
    const numbers = assignNumbers(derived, { baseRoot })
    const tasks = new Map()
    const order = []
    let openRootId = null
    for (const [timelineId, task] of derived) {
      const id = numbers.get(timelineId)
      const parentTaskId = numbers.get(task.info.parent) ?? null
      // A tree the stream stopped mentioning while Timeline is not running:
      // its still-active tasks keep absorbing everything after it otherwise.
      // While Timeline runs, snapshots stop for quiet stretches too, so only
      // the service's absence proves the work stopped with it.
      const abandoned = timelineLive() ? undefined : folded.lastTouch.get(task.treeId)
      const truncated = abandoned !== undefined
      const segments = task.segments.map((segment) => {
        const start = { atSeq: segment.start.atSeq, anchorSeq: segment.start.anchorSeq }
        // A root's first segment starts at its turn's opening message.
        if (parentTaskId === null && task.segments.indexOf(segment) === 0) {
          start.anchorSeq = turnOpeningSeq(session, start.anchorSeq)
        }
        const end = segment.end ?? (truncated ? { atSeq: abandoned.seq, anchorSeq: abandoned.anchorSeq } : undefined)
        return end === undefined ? { start } : { start, end: { atSeq: end.atSeq, anchorSeq: end.anchorSeq } }
      })
      const created = {
        id,
        // Kept for the wire: the enhanced Timeline panel keys its fold badges
        // by the Timeline task id, not by taskline's derived number.
        timelineId,
        parentTaskId,
        title: task.info.title,
        description: task.info.description,
        status: task.status,
        neverStarted: task.neverStarted,
        done: task.info.done,
        note: task.info.note,
        details: task.info.details,
        inherited: false,
        start: segments[0]?.start ?? { atSeq: task.firstSeq, anchorSeq: task.firstSeq },
        segments,
        foldedRanges: [],
        splitInto: [],
      }
      const last = segments[segments.length - 1]
      if (last?.end !== undefined) created.end = last.end
      tasks.set(id, created)
      order.push(id)
      if (parentTaskId === null && created.status === 'active') openRootId = id
    }
    result = { tasks, order, openRootId }
  }
  derivations.set(session, { seq, baseRoot, live, result })
  return result
}
