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
 * Rule A: one started task per level. A sibling in a started status (active,
 * paused, blocked) holds the level's slot until it is closed or retired — being
 * paused or blocked is not a release, because two open spans over one conversation
 * make attribution ambiguous (`task_read` counts one range, the planner another).
 */
function assertLevelFree(working, parentTaskId, exceptId, what) {
  for (const siblingId of working.order) {
    if (siblingId === exceptId) continue
    const sibling = working.tasks.get(siblingId)
    if (sibling === undefined || sibling.parentTaskId !== parentTaskId) continue
    if (!isStartedStatus(sibling.status)) continue
    throw new TaskRuleError('level-busy', `task ${sibling.id} is still ${sibling.status}; this level runs one task at a time — close or retire it before you ${what} (paused and blocked hold the slot too, use status "pending" to plan work ahead)`)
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
  const { atSeq, maxDepth, startBoundaryForRoot, startBoundaryForChild, endBoundary, unitCharsOf, maxUnitChars } = options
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
      // A task that claims an existing range: the model hands the boundary in
      // (fromSeq/toSeq over unattributed content), and the task is born closed
      // so it can never hold the single started-root slot (ADR 0021).
      const claims = patch.fromSeq !== undefined || patch.toSeq !== undefined
      if (claims) {
        if (parentTaskId !== null) throw new TaskRuleError('claim-span', 'a task that claims an existing range is a root task: omit parentTaskId')
        const fromSeq = Number(patch.fromSeq)
        const toSeq = Number(patch.toSeq)
        if (!Number.isFinite(fromSeq) || !Number.isFinite(toSeq) || toSeq < fromSeq) {
          throw new TaskRuleError('claim-span', 'fromSeq and toSeq must both be given, finite, and in order')
        }
        const claimStatus = patch.status === undefined ? 'done' : String(patch.status)
        if (claimStatus !== 'done' && claimStatus !== 'retired') {
          throw new TaskRuleError('claim-status', 'a task that claims an existing range is created closed: pass status "done" (default) or "retired"')
        }
        if (typeof unitCharsOf === 'function' && Number.isFinite(maxUnitChars)) {
          const chars = Number(unitCharsOf(fromSeq, toSeq))
          if (Number.isFinite(chars) && chars > maxUnitChars) {
            throw new TaskRuleError('unit-too-large', `this range holds about ${chars} characters, over the ${maxUnitChars} a fold unit may hold; claim a smaller part (the boundaries are the model's to pick)`)
          }
        }
        commit({
          op: 'create',
          task: {
            id: nextRootId(working),
            parentTaskId: null,
            title,
            ...(patch.description === undefined ? {} : { description: String(patch.description) }),
            start: { atSeq, anchorSeq: fromSeq },
            end: { atSeq, anchorSeq: toSeq },
            status: claimStatus,
          },
        })
        continue
      }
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
        // A started child needs a started parent, and its level runs one started
        // task at a time (rule A): paused and blocked hold the slot too, so a
        // sibling must be closed or retired before this one starts. A planned
        // child only needs a parent that is not closed.
        if (planned ? !isOpenStatus(parent.status) : !isStartedStatus(parent.status)) {
          throw new TaskRuleError(planned ? 'parent-closed' : 'parent-not-started', `parent task ${parentTaskId} is ${parent.status}${planned ? '' : `; start it (status "active") before starting a child under it, or plan the child with status "pending"`}`)
        }
        if (!planned) assertLevelFree(working, parentTaskId, null, `create a child under ${parentTaskId}`)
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
        // Close at a point: the task ends where its own work ended, and what follows
        // falls outside it. For a task left open past its work — not a way to shrink
        // an oversized task.
        const cutRaw = patch.toSeq ?? patch.endSeq
        if (cutRaw !== undefined) {
          const position = typeof options.toPosition === 'function' ? Number(options.toPosition(Number(cutRaw))) : Number(cutRaw)
          if (!Number.isFinite(position) || position < 0) throw new TaskRuleError('close-span', `the close point ${String(cutRaw)} is not on the surface`)
          const resolved = typeof options.seqAt === 'function' ? Number(options.seqAt(position)) : Number(cutRaw)
          const atChars = typeof options.ownCharsOf === 'function' ? Number(options.ownCharsOf(id, resolved)) : Number.NaN
          if (Number.isFinite(atChars) && atChars > maxUnitChars) {
            throw new TaskRuleError('unit-too-large', `closing ${id} at ${resolved} would still hold about ${atChars} characters of its own, over the ${maxUnitChars} a single fold unit may hold; move the close point earlier`)
          }
          commit({ op: 'close', id, atSeq, status: String(patch.status), end: { atSeq, anchorSeq: resolved } })
          continue
        }
        // A unit is never cut (ADR 0021): a task too large to fold whole must be
        // split into subtasks by the model before it can close.
        if (typeof unitCharsOf === 'function' && Number.isFinite(maxUnitChars)) {
          // A task still open has no `end` in the tree: count to the boundary this
          // close would write, or the ceiling check reads 0 and lets it through.
          const closingEnd = task.status === 'pending' ? task.start : endBoundary(id)
          // Measure what THIS task owns: sub-task content belongs to the sub-task and
          // is folded there, so a parent whose children cover its span is not oversized
          // just because the span looks big.
          const chars = Number(typeof options.ownCharsOf === 'function' ? options.ownCharsOf(id, closingEnd?.anchorSeq) : unitCharsOf(id, closingEnd?.anchorSeq))
          if (Number.isFinite(chars) && chars > maxUnitChars) {
            throw new TaskRuleError(
              'unit-too-large',
              `task ${id} spans about ${chars} characters, over the ${maxUnitChars} a single fold unit may hold; split it into contiguous subtasks first (task_tasks { splits: [{ id: "${id}", parts: [...] }] } — each part a title plus the seq it ends at, together covering the task in order; task_read { unitId: "${id}" } lists every step's seq with an excerpt and its characters so far). Page through those steps and cut where ONE PIECE OF WORK ends, not at a character count: each part must then hold no more than ${maxUnitChars} characters. Then close it`,
            )
          }
        }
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
        assertLevelFree(working, task.parentTaskId, id, `start ${id}`)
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

/**
 * Plan one split (ADR 0021): the model draws the boundary — the parts are
 * contiguous, in surface order, and together cover the parent's span; each
 * part becomes its own closed task under the parent, so every part folds as
 * one unit. The engine never cuts a unit itself; it only checks the shape.
 * @param tree the folded tree
 * @param parentId the task being divided
 * @param parts [{ title, fromSeq, toSeq, description?, note?, details? }]
 * @param options.atSeq the event sequence the parts' boundaries anchor to
 * @param options.maxUnitChars the unit ceiling
 * @param options.charsOf(fromSeq, toSeq) real char count of a part
 * @returns the split event
 */
/**
 * Every sub-task's own ranges, in SURFACE POSITIONS. A caller hands in `toPosition`
 * so a start or end whose seq has since been replaced still resolves; an unresolvable
 * edge is dropped rather than compared as a seq number.
 */
function childRangesOf(tree, parentId, openEndPos, toPosition) {
  const ranges = []
  for (const id of tree.order) {
    const child = tree.tasks.get(id)
    if (child === undefined || child.parentTaskId !== parentId) continue
    const segments = Array.isArray(child.segments) && child.segments.length > 0 ? child.segments : [{ start: child.start, end: child.end }]
    for (const segment of segments) {
      const fromPos = toPosition(Number(segment.start?.anchorSeq))
      if (fromPos === null) continue
      const toPos = segment.end === undefined ? Number(openEndPos) : toPosition(Number(segment.end?.anchorSeq))
      if (toPos === null) continue
      ranges.push({ id, fromPos, toPos })
    }
  }
  return ranges
}

/**
 * The runs a task owns itself: its span minus every sub-task range, in positions.
 * A split's parts tile these runs; a part never spans a sub-task (review #99).
 */
function ownRunsOf(startPos, endPos, children) {
  const runs = []
  let cursor = startPos
  const sorted = children.filter((range) => Number.isFinite(range.fromPos) && range.toPos >= startPos).sort((left, right) => left.fromPos - right.fromPos)
  for (const range of sorted) {
    const from = Math.max(range.fromPos, startPos)
    const to = Math.min(range.toPos, endPos)
    if (to < from) continue
    if (from > cursor) runs.push({ from: cursor, to: from - 1 })
    cursor = Math.max(cursor, to + 1)
  }
  if (cursor <= endPos) runs.push({ from: cursor, to: endPos })
  return runs
}
export function planSplit(tree, parentId, parts, options = {}) {
  const parent = tree.tasks.get(parentId)
  if (parent === undefined) throw new TaskRuleError('unknown-task', `unknown task ${parentId}`)
  if (!Array.isArray(parts) || parts.length < 2) throw new TaskRuleError('split-parts', 'a split needs at least two parts')
  if (parts.length > 16) throw new TaskRuleError('split-parts', 'a split holds at most 16 parts; divide further in a second split')
  const { atSeq, maxUnitChars, openEndSeq } = options
  // One coordinate for every comparison: SEQUENCES ARE IDENTITIES, never numbers to
  // subtract. `toPosition` relocates a seq that a fold or a store pass has replaced;
  // `seqAt` turns a position back into the seq an event has to carry.
  const toPosition = typeof options.toPosition === 'function'
    ? (seq) => { const position = Number(options.toPosition(Number(seq))); return Number.isFinite(position) && position >= 0 ? position : null }
    : (seq) => (Number.isFinite(Number(seq)) ? Number(seq) : null)
  const seqAt = typeof options.seqAt === 'function' ? (position) => Number(options.seqAt(position)) : (position) => Number(position)
  // Advancing one node. Positions are contiguous, so `position + 1` IS the next node.
  // A legacy caller that speaks in seqs may pass `nextSurfaceSeq`; it is honoured only
  // when no position map came with it — its own indexOf answers `nodes[0]` for a seq a
  // fold or store pass replaced, and that drags the parent's start back to the head.
  const advance = (position) => {
    if (typeof options.seqAt !== 'function' && typeof options.nextSurfaceSeq === 'function') {
      const next = toPosition(Number(options.nextSurfaceSeq(seqAt(position))))
      if (next !== null) return next
    }
    return position + 1
  }
  const segments = Array.isArray(parent.segments) && parent.segments.length > 0 ? parent.segments : [{ start: parent.start, end: parent.end }]
  // An OPEN task splits too (its close is refused while it is oversized, ADR 0021):
  // the parts cover what exists so far, and the task continues after the last part.
  const open = parent.end === undefined || segments.some((segment) => segment.end === undefined)
  let startPos = toPosition(Number(parent.start?.anchorSeq))
  let endPos = toPosition(open ? Number(openEndSeq) : Number(parent.end?.anchorSeq))
  // A range narrows the split to one run of a task: a closed parent whose children
  // cut its span into runs cannot be divided from its own edges, so the caller names
  // the run instead. Everything else (children inside it, balance, the ceiling) is
  // checked exactly as it is for a whole task.
  if (options.range !== undefined && options.range !== null) {
    const rangeFrom = toPosition(Number(options.range.fromSeq))
    const rangeTo = toPosition(Number(options.range.toSeq))
    if (rangeFrom === null || rangeTo === null) throw new TaskRuleError('split-span', 'the unit range is not on the surface any more')
    if (rangeTo < rangeFrom) throw new TaskRuleError('split-span', `the unit range ends (${seqAt(rangeTo)}) before it starts (${seqAt(rangeFrom)})`)
    startPos = rangeFrom
    endPos = rangeTo
  }
  if (startPos === null || endPos === null) {
    throw new TaskRuleError('split-span', open ? `task ${parentId} is open: pass the surface seq its parts end at (openEndSeq)` : `task ${parentId} has no complete span to divide`)
  }
  // The parts may stop before the surface's last message: the parent resumes right
  // after the last part and the tail stays in it.
  const balancedBefore = typeof options.isBalancedBefore === 'function' ? options.isBalancedBefore : () => true
  const balancedAfter = typeof options.isBalancedAfter === 'function' ? options.isBalancedAfter : () => true
  const children = childRangesOf(tree, parentId, endPos, toPosition)
  const ownRuns = ownRunsOf(startPos, endPos, children)
  if (ownRuns.length === 0) {
    throw new TaskRuleError('split-span', `task ${parentId} owns none of the surface it spans: its sub-tasks cover all of it — divide a sub-task instead`)
  }
  const planned = []
  let runIndex = 0
  let expectedFrom = ownRuns[0].from
  let lastTo = startPos - 1
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index]
    if (String(part?.title ?? '').trim() === '') throw new TaskRuleError('split-parts', `part ${index + 1} needs a title`)
    const toPos = toPosition(Number(part.toSeq))
    if (toPos === null) throw new TaskRuleError('split-parts', `part ${index + 1} needs its ending seq (toSeq)`)
    if (expectedFrom === undefined) throw new TaskRuleError('split-cover', `part ${index + 1} has no run left to cover: the parts already reach the end of what task ${parentId} owns`)
    if (toPos < expectedFrom) throw new TaskRuleError('split-cover', `part ${index + 1} ends at ${seqAt(toPos)}, before it starts at ${seqAt(expectedFrom)}`)
    if (toPos > endPos) throw new TaskRuleError('split-cover', `part ${index + 1} ends at ${seqAt(toPos)}, past the task's end (${seqAt(endPos)})`)
    // The last part ends on the unit's own end even when that end is not a balanced
    // point: it is the boundary the unit already has, not a cut the model chose.
    if (!(index === parts.length - 1 && toPos === endPos) && !balancedAfter(seqAt(toPos))) throw new TaskRuleError('split-span', `part ${index + 1} ends at seq ${seqAt(toPos)}, in the middle of a tool call and its result; task_read lists each step's seq, pick one that ends a step`)
    while (runIndex < ownRuns.length && ownRuns[runIndex].to < expectedFrom) runIndex += 1
    const run = ownRuns[runIndex]
    if (run === undefined) throw new TaskRuleError('split-cover', `part ${index + 1} starts past the last run task ${parentId} owns`)
    // The first part opens on the parent's own start, which is not a balanced point
    // by construction; only boundaries BETWEEN parts are checked.
    if (index > 0 && !balancedBefore(seqAt(expectedFrom))) throw new TaskRuleError('split-span', `part ${index + 1} would start at seq ${seqAt(expectedFrom)}, in the middle of a tool call and its result; end the part before it at a step boundary`)
    if (toPos > run.to) {
      const blocker = children.find((range) => range.fromPos <= run.to + 1 && range.toPos >= run.to + 1)
      const name = blocker === undefined ? 'a sub-task' : `sub-task ${blocker.id} (${seqAt(blocker.fromPos)}–${seqAt(blocker.toPos)})`
      throw new TaskRuleError('split-overlap', `part ${index + 1} spans ${name}; end the part before it and start the next part after it`)
    }
    planned.push({ part, fromPos: expectedFrom, toPos })
    lastTo = toPos
    if (toPos < run.to) {
      expectedFrom = advance(toPos)
    } else {
      runIndex += 1
      expectedFrom = ownRuns[runIndex] === undefined ? undefined : ownRuns[runIndex].from
    }
  }
  if (lastTo > endPos) {
    throw new TaskRuleError('split-cover', `the parts end at ${seqAt(lastTo)}, past the task's end (${seqAt(endPos)})`)
  }
  if (!open && lastTo !== endPos) {
    throw new TaskRuleError('split-cover', `the parts must end at the task's end (${seqAt(endPos)}); as given they end at ${seqAt(lastTo)}`)
  }
  if (typeof options.charsOf === 'function' && Number.isFinite(maxUnitChars)) {
    for (let index = 0; index < parts.length; index += 1) {
      const chars = Number(options.charsOf(seqAt(planned[index].fromPos), seqAt(planned[index].toPos)))
      if (Number.isFinite(chars) && chars > maxUnitChars) {
        if (planned[index].toPos === planned[index].fromPos) {
          throw new TaskRuleError('split-part-large', `part ${index + 1} is a single message of about ${chars} characters, over the ${maxUnitChars} a fold unit may hold; one message cannot be split at any seq — this task cannot be folded as it stands`)
        }
        throw new TaskRuleError('split-part-large', `part ${index + 1} holds about ${chars} characters, over the ${maxUnitChars} a fold unit may hold; cut it again where one piece of work ends, so each part stays one piece of work and fits`)
      }
    }
  }
  return {
    op: 'split',
    atSeq,
    parentId,
    ...(open ? { newParentStart: { atSeq, anchorSeq: seqAt(Math.min(advance(lastTo), endPos)) } } : {}),
    parts: planned.map(({ part, fromPos, toPos }) => ({
      title: String(part.title).trim(),
      fromSeq: seqAt(fromPos),
      toSeq: seqAt(toPos),
      ...(typeof part.description === 'string' ? { description: part.description } : {}),
      ...(typeof part.note === 'string' ? { note: part.note } : {}),
      ...(typeof part.details === 'string' ? { details: part.details } : {}),
    })),
  }
}

/**
 * What the sidebar may ask the model to do to a task, by the task's status now
 * (ADR 0011). The same rule plans the request on the host and picks the buttons
 * on the panel, so the two never disagree (review #74).
 * @param action a control request action
 * @param status the task's status
 * @returns whether the request can be made
 */
export function requestable(action, status) {
  const open = isOpenStatus(status)
  switch (action) {
    case 'start': return status === 'pending'
    case 'resume': return status === 'paused' || status === 'blocked'
    case 'reopen': return !open
    case 'pause': return open && status !== 'paused'
    case 'blocked': return open && status !== 'blocked'
    // done and retire: anything open.
    default: return open
  }
}

/**
 * Divide a run of unattributed conversation (ADR 0021): the model draws the
 * boundaries, the engine only checks them. The parts stay gaps — no task is
 * invented for them; a model that wants a task over unattributed content
 * creates one with a fromSeq/toSeq claim instead.
 * @param gapId the unit id `gap-<fromSeq>` the model named
 * @param parts [{ title, fromSeq, toSeq }]
 * @param options.atSeq event seq
 * @param options.gapFromSeq / options.gapToSeq the gap's own span (from the unit)
 * @param options.maxUnitChars the unit ceiling
 * @param options.charsOf(fromSeq, toSeq) real char count of a part
 * @returns the gap-split event
 */
export function planGapSplit(gapId, parts, options = {}) {
  // Same one coordinate as planSplit: a caller that hands in the surface position map
  // gets every comparison in positions and every emitted seq relocated back. A caller
  // that does not (older wiring, unit tests) keeps the plain sequence path.
  if (typeof options.toPosition !== 'function') return planGapSplitCore(gapId, parts, options)
  const seqAt = (position) => Number(options.seqAt(position))
  const toPosition = (seq) => {
    const position = Number(options.toPosition(Number(seq)))
    return Number.isFinite(position) && position >= 0 ? position : null
  }
  const gapFromPos = toPosition(Number(options.gapFromSeq))
  const gapToPos = toPosition(Number(options.gapToSeq))
  if (gapFromPos === null || gapToPos === null) {
    throw new TaskRuleError('gap-span', 'the run needs its span: pass gapFromSeq and gapToSeq from the unit')
  }
  const mapped = parts.map((part) => ({
    ...part,
    toSeq: toPosition(Number(part.toSeq)) ?? Number(part.toSeq),
  }))
  const event = planGapSplitCore(gapId, mapped, {
    ...options,
    gapFromSeq: gapFromPos,
    gapToSeq: gapToPos,
    nextSurfaceSeq: (position) => position + 1,
    isBalancedBefore: typeof options.isBalancedBefore === 'function' ? (position) => options.isBalancedBefore(seqAt(position)) : options.isBalancedBefore,
    isBalancedAfter: typeof options.isBalancedAfter === 'function' ? (position) => options.isBalancedAfter(seqAt(position)) : options.isBalancedAfter,
    charsOf: typeof options.charsOf === 'function' ? (from, to) => options.charsOf(seqAt(from), seqAt(to)) : options.charsOf,
  })
  return {
    ...event,
    gapFromSeq: seqAt(event.gapFromSeq),
    gapToSeq: seqAt(event.gapToSeq),
    parts: event.parts.map((part) => ({ ...part, fromSeq: seqAt(part.fromSeq), toSeq: seqAt(part.toSeq) })),
  }
}

function planGapSplitCore(gapId, parts, options = {}) {
  const match = /^gap-(\d+)$/.exec(String(gapId))
  if (match === null) throw new TaskRuleError('unknown-unit', `not an unattributed-run unit: ${String(gapId)} (its id is gap-<firstSeq>)`)
  const gapFromSeq = Number(options.gapFromSeq ?? match[1])
  const gapToSeq = Number(options.gapToSeq)
  if (!Number.isFinite(gapFromSeq) || !Number.isFinite(gapToSeq) || gapToSeq < gapFromSeq) {
    throw new TaskRuleError('gap-span', 'the run needs its span: pass gapFromSeq and gapToSeq from the unit')
  }
  if (!Array.isArray(parts) || parts.length < 2) throw new TaskRuleError('split-parts', 'a split needs at least two parts')
  if (parts.length > 16) throw new TaskRuleError('split-parts', 'a split holds at most 16 parts; divide further in a second split')
  const nextSurface = typeof options.nextSurfaceSeq === 'function' ? options.nextSurfaceSeq : (seq) => seq + 1
  const balancedBefore = typeof options.isBalancedBefore === 'function' ? options.isBalancedBefore : () => true
  const balancedAfter = typeof options.isBalancedAfter === 'function' ? options.isBalancedAfter : () => true
  const planned = []
  let expected = gapFromSeq
  let lastTo = gapFromSeq - 1
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index]
    if (String(part?.title ?? '').trim() === '') throw new TaskRuleError('split-parts', `part ${index + 1} needs a title`)
    const to = Number(part.toSeq)
    if (!Number.isFinite(to)) throw new TaskRuleError('split-parts', `part ${index + 1} needs its ending seq (toSeq)`)
    if (to < expected) throw new TaskRuleError('split-cover', `part ${index + 1} ends at ${to}, before it starts at ${expected}`)
    // The last part ends on the run's own end even when that end is not a
    // balanced point: it is the boundary the run already has.
    if (!(index === parts.length - 1 && to === gapToSeq) && !balancedAfter(to)) throw new TaskRuleError('split-span', `part ${index + 1} ends at seq ${to}, in the middle of a tool call and its result; task_read lists each step's seq, pick one that ends a step`)
    // The run's own first edge is the run's start, not a boundary the model chose.
    if (index > 0 && !balancedBefore(expected)) throw new TaskRuleError('split-span', `part ${index + 1} would start at seq ${expected}, in the middle of a tool call and its result; end the part before it at a step boundary`)
    planned.push({ part, fromSeq: expected, toSeq: to })
    lastTo = to
    if (index < parts.length - 1) {
      const next = Number(nextSurface(to))
      if (!Number.isFinite(next)) throw new TaskRuleError('split-cover', `no surface message follows seq ${to}`)
      expected = next
    }
  }
  if (lastTo !== gapToSeq) {
    throw new TaskRuleError('split-cover', `the parts must end at the run's end (seq ${gapToSeq}); as given they end at seq ${lastTo}`)
  }
  if (typeof options.charsOf === 'function' && Number.isFinite(options.maxUnitChars)) {
    for (let index = 0; index < parts.length; index += 1) {
      const chars = Number(options.charsOf(planned[index].fromSeq, planned[index].toSeq))
      if (Number.isFinite(chars) && chars > options.maxUnitChars) {
        const next = typeof options.nextSurfaceSeq === 'function' ? options.nextSurfaceSeq(planned[index].fromSeq) : undefined
        const single = next === undefined || Number(next) > Number(planned[index].toSeq)
        if (single) {
          throw new TaskRuleError('split-part-large', `part ${index + 1} is a single message of about ${chars} characters, over the ${options.maxUnitChars} a fold unit may hold; one message cannot be split at any seq — this run cannot be folded as it stands`)
        }
        throw new TaskRuleError('split-part-large', `part ${index + 1} holds about ${chars} characters, over the ${options.maxUnitChars} a fold unit may hold; cut it again where one piece of work ends, so each part stays one piece of work and fits`)
      }
    }
  }
  return {
    op: 'gap-split',
    atSeq: options.atSeq,
    gapFromSeq,
    gapToSeq,
    parts: planned.map(({ part, fromSeq, toSeq }) => ({ title: String(part.title).trim(), fromSeq, toSeq })),
  }
}
