/**
 * Fold taskline events into the task tree.
 *
 * The fold is the single source of truth for "what is the tree now": it never
 * invents state, and it is the only place where a task can change status.
 */
import { validateEvent } from './events.js'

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
    // Records the rules rejected while replaying: surfaced, never fatal.
    issues: [],
    error: null,
  }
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
  }
  }
  for (const raw of events) {
    try {
      validateEvent(raw)
      apply(raw)
    } catch (error) {
      if (!(error instanceof Error)) throw error
      const issue = { op: String(raw.op), id: raw.id ?? raw.task?.id ?? null, message: error.message }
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
