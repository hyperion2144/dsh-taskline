/** Bounded task rows for tool results: pure, no session imports, so it is testable alone. */

/** How many closed tasks a tool result carries; a long session closes hundreds. */
export const CLOSED_TASKS_LIMIT = 20

function taskRow(task) {
  return {
    id: task.id,
    // The Timeline task id the number was derived from (0.3.0): the enhanced
    // Timeline panel keys its fold badges by it.
    timelineId: task.timelineId ?? null,
    title: task.title,
    status: task.status,
    parentTaskId: task.parentTaskId,
    done: task.done,
    note: task.note,
    startSeq: task.start.anchorSeq,
    endSeq: task.end === undefined ? null : task.end.anchorSeq,
    foldState: task.foldState ?? 'none',
  }
}

/**
 * Client-friendly task rows, bounded: every open task (and its subtree) plus the
 * `touch` ids always come; closed tasks beyond the most recent ones are omitted
 * and counted, so a result never grows with the session's history.
 * @returns { tasks, omitted }
 */
export function taskSummary(tree, { touch = [], limit = CLOSED_TASKS_LIMIT } = {}) {
  const open = (task) => task.status === 'pending' || task.status === 'active' || task.status === 'paused' || task.status === 'blocked'
  const touched = new Set(touch)
  const rows = []
  const closed = []
  for (const id of tree.order) {
    const task = tree.tasks.get(id)
    if (open(task) || touched.has(id)) rows.push(taskRow(task))
    else closed.push(task)
  }
  // slice(-0) would return everything; a zero limit means no closed history.
  const recent = limit > 0 ? closed.slice(-limit) : []
  const omitted = closed.length - recent.length
  for (const task of recent) rows.push(taskRow(task))
  // Keep log order: creation order reads naturally in cards and trees.
  const order = new Map(tree.order.map((id, index) => [id, index]))
  rows.sort((a, b) => order.get(a.id) - order.get(b.id))
  return { tasks: rows, omitted }
}

