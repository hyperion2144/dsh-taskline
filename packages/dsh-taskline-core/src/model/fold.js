/**
 * Fold taskline events into the task tree.
 *
 * The fold is the single source of truth for "what is the tree now": it never
 * invents state, and it is the only place where a task can change status.
 */
import { isOpenStatus, isStartedStatus, translateLegacyEvent, validateEvent } from './events.js'

function must(tree, id) {
  const task = tree.tasks.get(id)
  if (task === undefined) throw new Error(`unknown task: ${id}`)
  return task
}

function emptyTree() {
  return {
    tasks: new Map(),
    order: [],
    openRootId: null,
    folds: [],
    recalls: [],
    nudges: [],
    // Records the rules rejected while replaying: surfaced, never fatal.
    issues: [],
    error: null,
  }
}

function setOpen(tree, task) {
  if (task.parentTaskId === null) tree.openRootId = task.id
}

function clearOpen(tree, task) {
  if (task.parentTaskId === null && tree.openRootId === task.id) tree.openRootId = null
}

function openChildOf(tree, id) {
  return tree.order
    .map((childId) => tree.tasks.get(childId))
    .find((candidate) => candidate.parentTaskId === id && isOpenStatus(candidate.status))
}

function unitRecord(unit) {
  return {
    id: unit.id,
    kind: unit.kind,
    ...(unit.taskId === null || unit.taskId === undefined ? {} : { taskId: unit.taskId }),
    ...(typeof unit.title === 'string' ? { title: unit.title } : {}),
    fromSeq: unit.fromSeq,
    toSeq: unit.toSeq,
  }
}

function attachFold(tree, event) {
  const units = Array.isArray(event.units) ? event.units : [event.unit]
  const record = {
    unitId: event.unit.id,
    kind: event.unit.kind,
    taskId: event.unit.taskId ?? null,
    title: typeof event.unit.title === 'string' ? event.unit.title : '',
    fromSeq: event.unit.fromSeq,
    toSeq: event.unit.toSeq,
    units: units.map(unitRecord),
    by: event.by,
    tokens: Number.isFinite(event.tokens) ? event.tokens : 0,
    afterTokens: Number.isFinite(event.afterTokens) ? event.afterTokens : null,
    summary: typeof event.summary === 'string' ? event.summary : '',
    compactionId: typeof event.compactionId === 'string' ? event.compactionId : null,
    trigger: typeof event.trigger === 'string' ? event.trigger : null,
    atSeq: event.atSeq,
  }
  tree.folds.push(record)
  for (const unit of units) {
    if (unit.taskId === null || unit.taskId === undefined) continue
    const task = tree.tasks.get(unit.taskId)
    if (task !== undefined) task.foldedRanges.push({ unitId: unit.id, fromSeq: unit.fromSeq, toSeq: unit.toSeq })
  }
}

/**
 * Fold taskline events in log order. v0.1 records are translated to their v0.2
 * meaning; a record the rules reject is skipped and recorded in `issues` so the
 * tree still renders — a broken log never takes the panel down.
 * @param events taskline events
 * @param options.foldState derive per-task none/partial/full from fold records
 * @returns tree with tasks, order, openRootId, folds, recalls, nudges, issues
 */
export function foldTaskEvents(events, { foldState = true } = {}) {
  const tree = emptyTree()
  const apply = (event) => {
    switch (event.op) {
      case 'create': {
        const task = event.task
        if (tree.tasks.has(task.id)) throw new Error(`duplicate task id: ${task.id}`)
        const parentTaskId = task.parentTaskId ?? null
        if (parentTaskId !== null) {
          const parent = must(tree, parentTaskId)
          // A started child needs a started parent (one started branch at a time);
          // a planned child only needs a parent that is not closed.
          const started = isStartedStatus(task.status ?? 'active')
          if (started ? !isStartedStatus(parent.status) : !isOpenStatus(parent.status)) {
            throw new Error(`parent task is not ${started ? 'started' : 'open'}: ${parentTaskId}`)
          }
          if (!task.id.startsWith(`${parentTaskId}.`)) throw new Error(`child id must extend parent id: ${task.id}`)
        } else if (tree.openRootId !== null && task.status !== 'pending') {
          // A planned root does not start work; only a started root is exclusive.
          throw new Error(`cannot create root task ${task.id}: task ${tree.openRootId} is still started`)
        }
        const created = {
          id: task.id,
          parentTaskId,
          title: task.title,
          description: typeof task.description === 'string' ? task.description : '',
          status: task.status ?? 'active',
          neverStarted: false,
          done: null,
          note: '',
          details: '',
          inherited: false,
          start: task.start,
          end: undefined,
          // Every [start, end] the task owned: create/reopen opens a segment,
          // close ends it. A reopened task keeps its earlier segments.
          segments: [{ start: task.start, end: undefined }],
          foldedRanges: [],
        }
        tree.tasks.set(task.id, created)
        tree.order.push(task.id)
        if (isStartedStatus(created.status)) setOpen(tree, created)
        break
      }
      case 'patch': {
        const task = must(tree, event.id)
        const changes = event.changes
        if (!isOpenStatus(task.status) && (changes.status !== undefined || changes.done !== undefined)) {
          throw new Error(`cannot change status or progress of closed task ${event.id}`)
        }
        if (changes.title !== undefined) task.title = changes.title
        if (changes.description !== undefined) task.description = changes.description
        if (changes.note !== undefined) task.note = changes.note
        if (changes.details !== undefined) task.details = changes.details
        if (changes.done !== undefined) task.done = [...changes.done]
        if (changes.start !== undefined) {
          task.start = changes.start
          if (task.segments.length > 0) task.segments[task.segments.length - 1].start = changes.start
        }
        if (changes.status !== undefined) {
          task.status = changes.status
          // Only a started root holds the single-root slot.
          if (task.parentTaskId === null) {
            if (isStartedStatus(changes.status) && tree.openRootId === null) setOpen(tree, task)
            else if (!isStartedStatus(changes.status) && tree.openRootId === task.id) clearOpen(tree, task)
          }
        }
        break
      }
      case 'close': {
        const task = must(tree, event.id)
        if (!isOpenStatus(task.status)) throw new Error(`cannot close task ${event.id}: it is ${task.status}`)
        const openChild = openChildOf(tree, event.id)
        if (openChild) throw new Error(`cannot close task ${event.id}: open child ${openChild.id}`)
        // Closing never cascades: every task is closed by its own explicit close.
        task.status = event.status
        task.end = event.end
        if (task.segments.length > 0) task.segments[task.segments.length - 1].end = event.end
        if (event.neverStarted === true) task.neverStarted = true
        clearOpen(tree, task)
        break
      }
      case 'reopen': {
        const task = must(tree, event.id)
        if (isOpenStatus(task.status)) throw new Error(`task is already open: ${event.id}`)
        if (task.parentTaskId === null && tree.openRootId !== null) {
          throw new Error(`cannot reopen task ${event.id}: task ${tree.openRootId} is still started`)
        }
        if (task.parentTaskId !== null && !isStartedStatus(tree.tasks.get(task.parentTaskId).status)) {
          throw new Error(`cannot reopen task ${event.id}: parent is not started`)
        }
        task.status = 'active'
        delete task.end
        // The new segment starts at the reopen itself; a following patch with
        // `changes.start` (#36) moves it to the exact boundary.
        const reopenStart = { atSeq: event.atSeq, anchorSeq: event.atSeq }
        task.start = reopenStart
        task.segments.push({ start: reopenStart, end: undefined })
        setOpen(tree, task)
        break
      }
      case 'fork': {
        for (const id of event.inheritedOpenIds) must(tree, id).inherited = true
        break
      }
      case 'fold':
        attachFold(tree, event)
        break
      case 'recall':
        tree.recalls.push({
          unitId: event.unitId,
          query: typeof event.query === 'string' ? event.query : null,
          chars: Number.isFinite(event.chars) ? event.chars : 0,
          atSeq: event.atSeq,
        })
        break
      case 'nudge':
        tree.nudges.push({ pressure: event.pressure, atSeq: event.atSeq })
        break
    }
  }
  for (const raw of events) {
    const event = translateLegacyEvent(raw)
    if (event === null || typeof event !== 'object') continue
    try {
      validateEvent(event)
      apply(event)
    } catch (error) {
      if (!(error instanceof Error)) throw error
      const issue = { op: String(event.op), id: event.id ?? event.task?.id ?? null, message: error.message }
      tree.issues.push(issue)
      tree.error = error.message
    }
  }
  if (foldState) {
    for (const task of tree.tasks.values()) task.foldState = foldStateOf(task)
  }
  return tree
}

/** none | partial | full: do the folded ranges cover the task's whole span? */
export function foldStateOf(task) {
  if (task.foldedRanges.length === 0) return 'none'
  const segments = Array.isArray(task.segments) ? task.segments : [{ start: task.start, end: task.end }]
  let total = 0
  const covered = new Set()
  for (const segment of segments) {
    if (segment.end === undefined) return 'partial'
    const start = segment.start.anchorSeq
    const end = segment.end.anchorSeq
    total += end - start + 1
    for (const range of task.foldedRanges) {
      for (let seq = Math.max(range.fromSeq, start); seq <= Math.min(range.toSeq, end); seq += 1) covered.add(seq)
    }
  }
  return covered.size >= total ? 'full' : 'partial'
}
