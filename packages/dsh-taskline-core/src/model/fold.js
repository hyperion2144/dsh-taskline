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
    // Every range a fold replaced: what decides whether a task's content is gone.
    foldedSpans: [],
    // Set when foldState ran: every node the folds replaced (timeline tasks merge after).
    replaced: null,
    recalls: [],
    nudges: [],
    // The model deferred a nudge without folding: it answers the nudge.
    defers: [],
    // Tool results whose middle the engine cut out in place.
    prunes: [],
    // Tool results stored on arrival (billion-context's CCR).
    ccrs: [],
    // Divided runs of unattributed conversation (gap-split): the parts stay gaps.
    gapSplits: [],
    // Pause and continue the sidebar asked for; the model applies them at its
    // next safe checkpoint (ADR 0011).
    requests: [],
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

/** One unit of a fold record: its span, and — when the writer split the checkpoint — its own summary and size. */
function unitRecord(unit) {
  return {
    id: unit.id,
    kind: unit.kind,
    ...(unit.taskId === null || unit.taskId === undefined ? {} : { taskId: unit.taskId }),
    ...(typeof unit.title === 'string' ? { title: unit.title } : {}),
    fromSeq: unit.fromSeq,
    toSeq: unit.toSeq,
    ...(Number.isFinite(unit.afterTokens) ? { afterTokens: unit.afterTokens } : {}),
    ...(typeof unit.summary === 'string' && unit.summary !== '' ? { summary: unit.summary } : {}),
    ...(Number.isFinite(unit.tokens) ? { tokens: unit.tokens } : {}),
    ...(unit.by === 'model' || unit.by === 'engine' ? { by: unit.by } : {}),
    ...(unit.truncated === true ? { truncated: true } : {}),
    ...(unit.discarded === true ? { discarded: true } : {}),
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
    // The whole replaced range when it was wider than the units (nodes between
    // them, or up to the protected window); recall of any unit returns this.
    ...spanOf(event),
    ...(Array.isArray(event.loose) && event.loose.length > 0 ? { loose: [...event.loose] } : {}),
    by: event.by,
    tokens: Number.isFinite(event.tokens) ? event.tokens : 0,
    afterTokens: Number.isFinite(event.afterTokens) ? event.afterTokens : null,
    summary: typeof event.summary === 'string' ? event.summary : '',
    compactionId: typeof event.compactionId === 'string' ? event.compactionId : null,
    trigger: typeof event.trigger === 'string' ? event.trigger : null,
    // The tier the checkpoint carries (a run of distill groups folds one tier up; originals are tier 1).
    tier: Math.min(3, Math.max(1, Math.round(event.tier ?? 1))),
    atSeq: event.atSeq,
  }
  tree.folds.push(record)
  // Without an explicit span the replaced range runs from the first unit to the
  // last, in surface order (their seqs need not ascend).
  const covered = record.span ?? { fromSeq: units[0].fromSeq, toSeq: units[units.length - 1].toSeq }
  tree.foldedSpans.push(covered)
  for (const unit of units) {
    if (unit.taskId === null || unit.taskId === undefined) continue
    const task = tree.tasks.get(unit.taskId)
    if (task !== undefined) task.foldedRanges.push({ unitId: unit.id, fromSeq: unit.fromSeq, toSeq: unit.toSeq })
  }
}

/** The replaced range of a fold record, when it was wider than its units. */
function spanOf(event) {
  const span = event.span
  if (span === null || span === undefined || typeof span !== 'object') return {}
  const fromSeq = Number(span.fromSeq)
  const toSeq = Number(span.toSeq)
  if (!Number.isFinite(fromSeq) || !Number.isFinite(toSeq)) return {}
  return { span: { fromSeq, toSeq } }
}

/**
 * Fold taskline events in log order. v0.1 records are translated to their v0.2
 * meaning; a record the rules reject is skipped and recorded in `issues` so the
 * tree still renders — a broken log never takes the panel down.
 * @param events taskline events
 * @param options.foldState derive per-task none/partial/full from fold records
 * @param options.surface the surface model: the seqs on it now, and every node that ever was, in surface order
/**
 * The status a control request asks for.
 * @param action 'pause' or 'resume'
 * @returns the task status the request is settled by
 */
export function requestTarget(action) {
  switch (action) {
    case 'pause': return 'paused'
    case 'blocked': return 'blocked'
    case 'done': return 'done'
    case 'retire': return 'retired'
    // start, resume and reopen all put the task back to active.
    default: return 'active'
  }
}

/**
 * Settle the requests waiting on a task once its status moved: the one whose
 * target was reached is applied, the others missed it. Requests already
 * settled stay as they are.
 * @param tree the tree being folded
 * @param task the task whose status just changed
 */
function settleRequests(tree, task) {
  for (const request of tree.requests) {
    if (request.id !== task.id || request.outcome !== 'pending') continue
    request.outcome = requestTarget(request.action) === task.status ? 'applied' : 'missed'
  }
}

/**
 * Fold taskline events in log order. v0.1 records are translated to their v0.2
 * meaning; a record the rules reject is skipped and recorded in `issues` so the
 * tree still renders — a broken log never takes the panel down.
 * @param events taskline events
 * @param options.foldState derive per-task none/partial/full from fold records
 * @param options.surface the surface model: the seqs on it now, and every node that ever was, in surface order
 * @returns tree with tasks, order, openRootId, folds, recalls, nudges, requests, issues
 */
export function foldTaskEvents(events, { foldState = true, surface } = {}) {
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
          ...(task.end === undefined ? {} : { end: task.end }),
          // Every [start, end] the task owned: create/reopen opens a segment,
          // close ends it. A reopened task keeps its earlier segments. A task
          // that claims an existing range (ADR 0021) is created with its
          // segment already closed.
          segments: [{ start: task.start, end: task.end }],
          foldedRanges: [],
          splitInto: [],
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
          settleRequests(tree, task)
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
        settleRequests(tree, task)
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
        settleRequests(tree, task)
        break
      }
      case 'split': {
        const parent = must(tree, event.parentId)
        // The parts together are the parent's span: contiguous, in order,
        // covering it — the model drew the boundary, the engine only checks it.
        const spans = event.parts
        for (let index = 0; index < spans.length; index += 1) {
          const part = spans[index]
          const id = `${parent.id}.${tree.order.filter((other) => other.startsWith(`${parent.id}.`)).length + 1}`
          const created = {
            id,
            parentTaskId: parent.id,
            title: part.title,
            description: typeof part.description === 'string' ? part.description : '',
            // A part is a closed slice of history: it folds on its own (ADR 0021),
            // so it is done — inheriting the open parent's status would leave it
            // un-foldable forever while its span is already ended.
            status: 'done',
            neverStarted: false,
            done: null,
            note: typeof part.note === 'string' ? part.note : '',
            details: typeof part.details === 'string' ? part.details : '',
            inherited: false,
            start: { atSeq: event.atSeq, anchorSeq: part.fromSeq },
            end: undefined,
            segments: [],
            foldedRanges: [],
          }
          // Each part is a closed segment of history: it starts at its first
          // surface seq and ends at its last, so it folds on its own.
          created.segments = [{ start: created.start, end: { atSeq: event.atSeq, anchorSeq: part.toSeq } }]
          created.end = { atSeq: event.atSeq, anchorSeq: part.toSeq }
          tree.tasks.set(id, created)
          tree.order.push(id)
        }
        // An open parent continues after the last part: its remaining work starts
        // where the split ends, so the parent never claims the parts twice.
        if (event.newParentStart !== undefined) {
          parent.start = event.newParentStart
          const last = parent.segments[parent.segments.length - 1]
          if (last !== undefined && last.end === undefined) last.start = event.newParentStart
        }
        parent.splitInto = tree.order.filter((other) => other.startsWith(`${parent.id}.`))
        break
      }
      // A divided run of unattributed conversation (ADR 0021): the parts stay
      // gaps — no task is invented for them.
      case 'gap-split': {
        tree.gapSplits.push({
          gapFromSeq: event.gapFromSeq,
          gapToSeq: event.gapToSeq,
          parts: event.parts.map((part) => ({
            title: part.title,
            fromSeq: part.fromSeq,
            toSeq: part.toSeq,
          })),
          atSeq: event.atSeq,
        })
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
      case 'prune':
        tree.prunes.push({
          seq: event.seq,
          taskId: event.taskId ?? null,
          tool: typeof event.tool === 'string' ? event.tool : null,
          before: Number.isFinite(event.before) ? event.before : null,
          after: Number.isFinite(event.after) ? event.after : null,
          atSeq: event.atSeq,
        })
        break
      case 'ccr':
        tree.ccrs.push({
          seq: event.seq,
          taskId: event.taskId ?? null,
          tool: typeof event.tool === 'string' ? event.tool : null,
          chars: Number.isFinite(event.chars) ? event.chars : null,
          atSeq: event.atSeq,
        })
        break
      case 'nudge':
        // `totalTokens`: the context the nudge saw; growth is measured from it.
        tree.nudges.push({
          pressure: event.pressure,
          atSeq: event.atSeq,
          ...(event.totalTokens === undefined ? {} : { totalTokens: event.totalTokens }),
          // The over-ceiling notice's de-dupe key: without it every replay saw a
          // record with no signature and sent the notice again, every step.
          ...(event.oversized === undefined ? {} : { oversized: event.oversized }),
          ...(event.tier === undefined ? {} : { tier: event.tier }),
        })
        break
      case 'nudge-defer':
        tree.defers.push({ atSeq: event.atSeq, reason: event.reason })
        break
      case 'request': {
        must(tree, event.id)
        if (!['pause', 'resume', 'start', 'done', 'blocked', 'retire', 'reopen'].includes(event.action)) throw new TypeError(`invalid request action: ${String(event.action)}`)
        // A newer request for the same task replaces what was still waiting on it.
        for (const request of tree.requests) {
          if (request.id === event.id && request.outcome === 'pending') request.outcome = 'superseded'
        }
        tree.requests.push({ id: event.id, action: event.action, text: event.text, atSeq: event.atSeq, ...(event.at === undefined ? {} : { at: event.at }), delivery: 'pending', outcome: 'pending' })
        break
      }
      case 'request-delivery': {
        const request = tree.requests.find((entry) => entry.atSeq === event.requestAt)
        if (request !== undefined) request.delivery = event.delivery
        break
      }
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
    // Every node the folds replaced; a task's content is gone where one of them lies.
    const replaced = replacedBy(tree.foldedSpans, surface)
    tree.replaced = replaced
    for (const task of tree.tasks.values()) task.foldState = foldStateOf(task, surface, replaced)
  }
  return tree
}

// seq -> position in a surface history, built once per history array.
const positions = new WeakMap()

/** Position of a seq in the surface history; -1 when it never reached the surface. */
function positionIn(history, seq) {
  let index = positions.get(history)
  if (index === undefined) {
    index = new Map()
    history.forEach((entry, position) => index.set(entry, position))
    positions.set(history, index)
  }
  const position = index.get(seq)
  return position === undefined ? -1 : position
}

/** The surface a fold state is read against: what is on it now, and every node that ever was, in order. */
function surfaceView(surface) {
  if (surface === undefined || surface === null) return null
  const nodes = Array.isArray(surface.nodes) ? surface.nodes : Array.isArray(surface) ? surface : null
  if (nodes === null) return null
  return { live: new Set(nodes), history: Array.isArray(surface.history) ? surface.history : null }
}

/**
 * Every node the folds replaced. A span's two ends are positions: the nodes
 * between them that are no longer on the surface are what it replaced — a later
 * fold of the same range's checkpoint does not bring them back. Seq numbers do
 * not ascend along the surface, so without a history the numeric interval is only
 * a fallback.
 */
function replacedBy(spans, surface) {
  const view = surfaceView(surface)
  const history = view === null ? null : view.history
  const gone = new Set()
  for (const span of spans) {
    const from = history === null ? -1 : positionIn(history, span.fromSeq)
    const to = history === null ? -1 : positionIn(history, span.toSeq)
    if (from === -1 || to === -1) {
      for (let seq = Math.min(span.fromSeq, span.toSeq); seq <= Math.max(span.fromSeq, span.toSeq); seq += 1) gone.add(seq)
      continue
    }
    for (let position = Math.min(from, to); position <= Math.max(from, to); position += 1) {
      const seq = history[position]
      if (!view.live.has(seq)) gone.add(seq)
    }
  }
  return gone
}

/** none | partial | full: has the task's content been replaced by folds? */
export function foldStateOf(task, surface, replaced) {
  const segments = Array.isArray(task.segments) ? task.segments : [{ start: task.start, end: task.end }]
  // What counts is the surface: log rows that never reach it (step/start,
  // step/end, records) are not foldable and must not keep a task `partial` for
  // ever. `replaced` is every node any fold replaced (a batch covers nodes no
  // unit of the task owns); without it, the task's own folded ranges decide.
  const view = surfaceView(surface)
  const history = view === null ? null : view.history
  const gone = replaced instanceof Set ? replaced : new Set(task.foldedRanges.flatMap((range) => {
    const seqs = []
    for (let seq = Math.min(range.fromSeq, range.toSeq); seq <= Math.max(range.fromSeq, range.toSeq); seq += 1) seqs.push(seq)
    return seqs
  }))
  let total = 0
  let covered = 0
  let open = false
  for (const segment of segments) {
    // A segment still open (the task is running): what was folded so far is partial.
    if (segment.end === undefined) {
      open = true
      continue
    }
    const start = segment.start.anchorSeq
    const end = segment.end.anchorSeq
    const from = history === null ? -1 : positionIn(history, start)
    const to = history === null ? -1 : positionIn(history, end)
    if (from !== -1 && to !== -1) {
      // The task owns the nodes between its two anchors in surface order. A node
      // counts while it is on the surface or was folded away; one a rewind took is
      // neither.
      for (let position = Math.min(from, to); position <= Math.max(from, to); position += 1) {
        const seq = history[position]
        if (gone.has(seq)) {
          total += 1
          covered += 1
        } else if (view === null || view.live.has(seq)) total += 1
      }
      continue
    }
    for (let seq = Math.min(start, end); seq <= Math.max(start, end); seq += 1) {
      if (gone.has(seq)) {
        total += 1
        covered += 1
      } else if (view === null || view.live.has(seq)) total += 1
    }
  }
  if (covered === 0) return 'none'
  if (open) return 'partial'
  // Nothing of the task is left to fold.
  return total === 0 || covered >= total ? 'full' : 'partial'
}
