/**
 * Task lifecycles derived from Timeline tree snapshots.
 *
 * Timeline rewrites the whole tree on every update, so a diff between
 * neighbouring snapshots yields the only three facts attribution needs:
 * a task first appeared, it entered `active`, and it entered `done`/`retired`
 * (plan §6.2). Rules beyond those three keep the result determinate even
 * when the model breaks the one-active-at-a-time discipline:
 *
 * - Handover: while a task is active, another task with no ancestor relation
 *   entering active ends the former's current segment — every message then
 *   belongs to the most recently started task, and returning to the first
 *   task opens its next segment. A handed-off task does NOT reopen while the
 *   snapshots keep saying `active`; only a real leave-and-return does.
 * - Never started: `done`/`retired` without ever having been active opens no
 *   segment and marks the task `neverStarted` (its planning cost is a gap).
 * - Removal: `plugin:timeline/remove` closes the open segments of the tree's
 *   tasks at that position; an import of the same tree resumes tracking.
 */

const CLOSED = new Set(['done', 'retired'])
const ACTIVE = 'active'

const emptyDerived = (record, entry) => ({
    id: entry.task.id,
    treeId: entry.treeId,
    info: snapshotInfo(entry.task),
    // Latest snapshot wins for every content field; status transitions are the
    // only thing the diff reasons about beyond that.
    status: entry.task.status,
    firstSeq: record.seq,
    neverStarted: false,
    segments: [],
  })

const snapshotInfo = (task) => ({
  parent: task.parent ?? null,
  title: typeof task.title === 'string' ? task.title : '',
  description: typeof task.description === 'string' ? task.description : '',
  note: typeof task.note === 'string' ? task.note : '',
  details: typeof task.details === 'string' ? task.details : '',
  done: Array.isArray(task.done) ? [...task.done] : null,
  priority: task.priority ?? null,
})

const boundary = (record) => ({ atSeq: record.seq, anchorSeq: record.anchorSeq })

const isAncestorOf = (derived, all, candidateId) => {
  let parent = derived.info.parent
  const seen = new Set()
  while (typeof parent === 'string' && !seen.has(parent)) {
    if (parent === candidateId) return true
    seen.add(parent)
    parent = all.get(parent)?.info.parent ?? null
  }
  return false
}

const lastSegment = (derived) => derived.segments[derived.segments.length - 1]

/** Open the task's next segment; a root's start anchor is rewritten later (index.js). */
function openSegment(derived, record) {
  derived.segments.push({ start: boundary(record) })
}

/** Close the open segment, if any. */
function closeSegment(derived, record) {
  const segment = lastSegment(derived)
  if (segment !== undefined && segment.end === undefined) segment.end = boundary(record)
}

/**
 * Handover: end every other open active task's segment at this task's start.
 * Ancestor chains are exempt: a parent staying active while its child starts
 * is normal nesting (the parent's span covers the child's, and the planner
 * subtracts the child's range), not a switch.
 */
function handover(starting, all, record) {
  for (const other of all.values()) {
    if (other === starting) continue
    if (other.status !== ACTIVE) continue
    const segment = lastSegment(other)
    if (segment === undefined || segment.end !== undefined) continue
    if (isAncestorOf(other, all, starting.id)) continue
    if (isAncestorOf(starting, all, other.id)) continue
    segment.end = boundary(record)
  }
}

function diffSnapshot(previous, next, record, all) {
  const seen = new Set()
  for (const task of next.tasks) {
    if (typeof task?.id !== 'string' || task.id.length === 0) continue
    seen.add(task.id)
    const derived = all.get(task.id)
    if (derived === undefined) {
      const created = emptyDerived(record, { treeId: next.treeId, task })
      all.set(task.id, created)
      if (task.status === ACTIVE) {
        openSegment(created, record)
        handover(created, all, record)
      } else if (CLOSED.has(task.status)) {
        created.neverStarted = true
      }
      continue
    }
    derived.info = snapshotInfo(task)
    const wasActive = derived.status === ACTIVE
    derived.status = task.status
    if (task.status === ACTIVE) {
      const segment = lastSegment(derived)
      const hasOpen = segment !== undefined && segment.end === undefined
      // Re-entry only after a real leave: closed then reopened, or planned
      // (pending) then started. An active->active transition never reopens,
      // so a task handed over to a newer one keeps its content there until
      // the model actually pauses or closes it.
      if (!hasOpen && !wasActive) {
        openSegment(derived, record)
        handover(derived, all, record)
      }
    } else if (CLOSED.has(task.status)) {
      closeSegment(derived, record)
      if (lastSegment(derived) === undefined) derived.neverStarted = true
    }
  }
  // A task dropped from the snapshot (tree replaced without it): close it out.
  for (const id of previous.keys()) {
    if (seen.has(id)) continue
    const derived = all.get(id)
    if (derived === undefined || derived.treeId !== next.treeId) continue
    closeSegment(derived, record)
    if (derived.segments.length === 0) derived.neverStarted = true
    if (!CLOSED.has(derived.status)) derived.status = 'retired'
  }
}

/**
 * Fold the record stream into per-task lifecycles.
 * @param records timeline records in log order, each `{ seq, type, data, anchorSeq }`
 * @returns { tasks, lastTouch } — `tasks`: Map<timelineTaskId, derived> in
 * first-appearance order; `lastTouch`: Map<treeId, the last record that
 * mentioned the tree> — a caller that needs to close open segments of a tree
 * the stream stopped mentioning (Timeline was disabled mid-session) reads it.
 */
export function deriveLifecycles(records) {
  const trees = new Map()
  const lastTouch = new Map()
  const all = new Map()
  for (const record of records) {
    const type = record.type
    if (type === 'plugin:timeline/tree' || type === 'plugin:timeline/import') {
      const tree = record.data?.tree
      if (tree === null || typeof tree !== 'object' || !Array.isArray(tree.tasks)) continue
      const treeId = tree.id
      lastTouch.set(treeId, record)
      const state = trees.get(treeId) ?? { tree: null, tasks: new Map() }
      const previous = state.tasks
      const next = { treeId, tasks: tree.tasks }
      diffSnapshot(previous, next, record, all)
      state.tree = tree
      state.tasks = new Map(tree.tasks.filter((task) => typeof task?.id === 'string').map((task) => [task.id, task]))
      trees.set(treeId, state)
      continue
    }
    if (type === 'plugin:timeline/remove') {
      const treeId = record.data?.treeId
      const state = trees.get(treeId)
      if (state === undefined) continue
      lastTouch.set(treeId, record)
      for (const task of state.tree?.tasks ?? []) {
        const derived = all.get(task.id)
        if (derived === undefined) continue
        closeSegment(derived, record)
        if (derived.segments.length === 0) derived.neverStarted = true
        if (!CLOSED.has(derived.status)) derived.status = 'retired'
      }
      continue
    }
    if (type === 'plugin:timeline/select' || type === 'plugin:timeline/import-ready') {
      const treeId = record.data?.treeId
      if (typeof treeId === 'string' && trees.has(treeId)) lastTouch.set(treeId, record)
    }
    // Other kinds carry no task state.
  }
  return { tasks: all, lastTouch }
}
