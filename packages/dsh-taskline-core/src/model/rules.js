/**
 * Turn `task_tasks` patches into taskline events without touching the log.
 *
 * The hard rules live here and in the fold: tasks are only created explicitly,
 * at most one root task is STARTED at a time (planned roots do not count), a
 * planned task starts through a status patch that stamps its real start,
 * nothing closes a task except an explicit close, and closing never cascades.
 */
import { TaskRuleError, depthOfId, isClosedStatus, isOpenStatus, isStartedStatus } from './events.js'

/** Next root id: t-<largest existing root index + 1>. */
export function nextRootId(tree) {
  let max = 0
  for (const id of tree.order) {
    const match = /^t-(\d+)$/.exec(id)
    if (match) max = Math.max(max, Number(match[1]))
  }
  return `t-${max + 1}`
}

/** Next child id under a parent: t-1.<largest existing child index + 1>. */
export function nextChildId(tree, parentId) {
  let max = 0
  for (const id of tree.order) {
    if (!id.startsWith(`${parentId}.`)) continue
    const tail = id.slice(parentId.length + 1)
    if (!tail.includes('.')) max = Math.max(max, Number(tail))
  }
  return `${parentId}.${max + 1}`
}

function pickChanges(patch) {
  const changes = {}
  for (const key of ['title', 'description', 'note', 'details']) {
    if (patch[key] !== undefined) changes[key] = String(patch[key])
  }
  if (patch.done !== undefined) changes.done = patch.done
  if (patch.status !== undefined && isOpenStatus(String(patch.status))) changes.status = String(patch.status)
  return changes
}

function openChildOf(working, id) {
  return working.order
    .map((childId) => working.tasks.get(childId))
    .find((child) => child !== undefined && child.parentTaskId === id && isOpenStatus(child.status))
}

function applyLocally(working, event) {
  switch (event.op) {
    case 'create': {
      const task = event.task
      working.tasks.set(task.id, {
        ...task,
        parentTaskId: task.parentTaskId ?? null,
        status: task.status ?? 'active',
        foldedRanges: [],
      })
      working.order.push(task.id)
      if ((task.parentTaskId ?? null) === null && isStartedStatus(task.status ?? 'active')) working.openRootId = task.id
      break
    }
    case 'patch': {
      const task = working.tasks.get(event.id)
      if (task === undefined) break
      Object.assign(task, event.changes)
      if (event.changes.status !== undefined && task.parentTaskId === null) {
        if (isStartedStatus(event.changes.status) && working.openRootId === null) working.openRootId = task.id
        else if (!isStartedStatus(event.changes.status) && working.openRootId === task.id) working.openRootId = null
      }
      break
    }
    case 'close': {
      const task = working.tasks.get(event.id)
      if (task !== undefined) {
        task.status = event.status
        if (event.neverStarted === true) task.neverStarted = true
        if (task.parentTaskId === null && working.openRootId === event.id) working.openRootId = null
      }
      break
    }
    case 'reopen': {
      const task = working.tasks.get(event.id)
      if (task !== undefined) {
        task.status = 'active'
        if (task.parentTaskId === null) working.openRootId = event.id
      }
      break
    }
    default:
  }
}

function assertReopenAllowed(working, task) {
  if (task.parentTaskId === null && working.openRootId !== null) {
    throw new TaskRuleError('root-open', `task ${working.openRootId} is still started; close it before reopening ${task.id}`)
  }
  // Reopening starts the task: its parent must be started too.
  if (task.parentTaskId !== null && !isStartedStatus(working.tasks.get(task.parentTaskId).status)) {
    throw new TaskRuleError('parent-not-started', `cannot reopen task ${task.id}: parent is not started`)
  }
}

/**
 * Plan the events for one batch of patches.
 * @param tree folded tree the patches apply to (changed only through the returned events)
 * @param patches `task_tasks` patches in order
 * @param options.atSeq session seq stamped on every event
 * @param options.maxDepth nesting limit (0 disables nesting)
 * @param options.startBoundaryForRoot() boundary for a new root task
 * @param options.startBoundaryForChild(parentId) boundary for a new child
 * @param options.endBoundary(taskId) boundary written when a task closes
 * @returns events to validate and append
 */
export function planPatches(tree, patches, options) {
  if (!Array.isArray(patches) || patches.length === 0) {
    throw new TaskRuleError('no-patches', 'patches must be a non-empty array')
  }
  const { atSeq, maxDepth, startBoundaryForRoot, startBoundaryForChild, endBoundary } = options
  const events = []
  // A local view of the tree as the batch is applied, so later patches see earlier ones.
  const working = { tasks: new Map(tree.tasks), order: [...tree.order], openRootId: tree.openRootId }
  // The end of the latest close made earlier in this batch: a root task started
  // or created after it begins there, not at the turn's user message — which
  // precedes the work the close just finished.
  let closedInBatch
  const commit = (event) => {
    events.push(event)
    applyLocally(working, event)
  }

  for (const patch of patches) {
    if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) {
      throw new TaskRuleError('bad-patch', 'each patch must be an object')
    }

    if (patch.id === undefined) {
      const title = typeof patch.title === 'string' ? patch.title.trim() : ''
      if (title.length === 0) throw new TaskRuleError('title-required', 'a new task needs a title')
      const parentTaskId = patch.parentTaskId === undefined || patch.parentTaskId === null ? null : String(patch.parentTaskId)
      let id
      let start
      // status 'pending' plans the task: it is created but not started.
      const planned = patch.status !== undefined && String(patch.status) === 'pending'
      if (parentTaskId === null) {
        if (working.openRootId !== null && !planned) {
          throw new TaskRuleError('root-open', `task ${working.openRootId} is still started; close it before starting another root task, plan it with status "pending", or create a child with parentTaskId`)
        }
        id = nextRootId(working)
        start = startBoundaryForRoot(closedInBatch)
      } else {
        const parent = working.tasks.get(parentTaskId)
        if (parent === undefined) throw new TaskRuleError('unknown-task', `unknown parent task ${parentTaskId}`)
        // A started child needs a started parent, so only one branch is started at a
        // time; a planned child only needs a parent that is not closed.
        if (planned ? !isOpenStatus(parent.status) : !isStartedStatus(parent.status)) {
          throw new TaskRuleError(planned ? 'parent-closed' : 'parent-not-started', `parent task ${parentTaskId} is ${parent.status}${planned ? '' : `; start it (status "active") before starting a child under it, or plan the child with status "pending"`}`)
        }
        if (maxDepth === 0) throw new TaskRuleError('depth', 'nesting is disabled (nesting.maxDepth=0)')
        const depth = depthOfId(parentTaskId) + 1
        if (depth > maxDepth) throw new TaskRuleError('depth', `nesting depth ${depth} exceeds nesting.maxDepth=${maxDepth}`)
        id = nextChildId(working, parentTaskId)
        start = startBoundaryForChild(parentTaskId)
      }
      commit({
        op: 'create',
        task: {
          id,
          parentTaskId,
          title,
          ...(patch.description === undefined ? {} : { description: String(patch.description) }),
          start,
          ...(planned ? { status: 'pending' } : {}),
        },
      })
      const rest = pickChanges({ ...patch, title: undefined, description: undefined, status: planned ? undefined : patch.status })
      if (Object.keys(rest).length > 0) commit({ op: 'patch', id, atSeq, changes: rest })
      // A closing status on a brand-new task is the one explicit close it needs.
      if (patch.status !== undefined && isClosedStatus(String(patch.status))) {
        commit({ op: 'close', id, atSeq, status: String(patch.status), end: endBoundary(id) })
        closedInBatch = events.at(-1).end
      }
      continue
    }

    const id = String(patch.id)
    const task = working.tasks.get(id)
    if (task === undefined) throw new TaskRuleError('unknown-task', `unknown task ${id}`)
    const changes = pickChanges(patch)
    const requestedStatus = patch.status === undefined ? undefined : String(patch.status)

    if (requestedStatus !== undefined && isClosedStatus(requestedStatus)) {
      if (isOpenStatus(task.status)) {
        const openChild = openChildOf(working, id)
        if (openChild) throw new TaskRuleError('open-children', `cannot close task ${id}: child ${openChild.id} is still open; close planned children first (children before parents, all in one call)`)
        // Closing a task that never started leaves no span: the end is its own start.
        if (task.status === 'pending') commit({ op: 'close', id, atSeq, status: requestedStatus, end: task.start, neverStarted: true })
        else {
          commit({ op: 'close', id, atSeq, status: requestedStatus, end: endBoundary(id) })
          closedInBatch = events.at(-1).end
        }
      }
      const afterClose = { ...changes }
      delete afterClose.done
      delete afterClose.status
      if (Object.keys(afterClose).length > 0) commit({ op: 'patch', id, atSeq, changes: afterClose })
      continue
    }

    // Starting a planned task: it takes the single-root slot (roots) or needs an
    // open parent (children), and its span starts here, not at planning time.
    if (task.status === 'pending' && requestedStatus !== undefined && isStartedStatus(requestedStatus)) {
      if (task.parentTaskId === null && working.openRootId !== null && working.openRootId !== id) {
        throw new TaskRuleError('root-open', `task ${working.openRootId} is still started; close it before starting ${id}`)
      }
      if (task.parentTaskId !== null) {
        const parent = working.tasks.get(task.parentTaskId)
        if (parent === undefined || !isStartedStatus(parent.status)) {
          throw new TaskRuleError('parent-not-started', `cannot start task ${id}: parent is not started; start the parent (status "active") first so only one branch is started`)
        }
        changes.start = startBoundaryForChild(task.parentTaskId)
      } else {
        changes.start = startBoundaryForRoot(closedInBatch)
      }
    }

    if (!isOpenStatus(task.status)) {
      const reopens = requestedStatus !== undefined || changes.done !== undefined
      if (!reopens) {
        // Notes on a closed task stay a plain edit; nothing else may change.
        const notes = { note: changes.note, details: changes.details, title: changes.title, description: changes.description }
        const kept = Object.fromEntries(Object.entries(notes).filter(([, value]) => value !== undefined))
        if (Object.keys(kept).length > 0) commit({ op: 'patch', id, atSeq, changes: kept })
        continue
      }
      assertReopenAllowed(working, task)
      commit({ op: 'reopen', id, atSeq })
      // A reopened task owns only the work after the reopen: its start moves to
      // now, like starting a planned task, so it cannot claim the session since
      // its original start (ADR 0004).
      changes.start = task.parentTaskId === null ? startBoundaryForRoot(closedInBatch) : startBoundaryForChild(task.parentTaskId)
    }
    if (Object.keys(changes).length > 0) commit({ op: 'patch', id, atSeq, changes })
  }
  return events
}
