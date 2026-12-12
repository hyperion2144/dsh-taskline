/**
 * Model-facing task tools (timeline-shaped): task_tree, task_tasks, task_read.
 *
 * Every write goes through `planPatches`, so the hard rules (explicit creation
 * only, one open root, nothing closes without an explicit close) hold no matter
 * what the caller sends.
 */
import { lastBoundary, positionOf, rootStartBoundary, surfaceSeqs, turnLayout } from '../attribution/index.js'
import { surfaceText } from '../recall/select.js'
import { eventAt, messageText } from '../attribution/anchors.js'
import { TaskRuleError, planGapSplit, planPatches, planSplit } from '../model/index.js'
import { appendEvent, buildTree, readEvents, surfaceFor } from '../records.js'
import { texts } from './i18n.js'
import { taskSummary } from './summary.js'
import { unitIndex } from '../units/index.js'

/** How many foldable units one read lists; the rest are counted. */
export const UNITS_LIMIT = 20
/** How many fold records one read lists (newest); the rest are counted. */
export const FOLDS_LIMIT = 20
/** How many steps one page of a unit's step list holds; `offset` pages the rest. */
export const STEP_PAGE = 400
/** How much of a step the list quotes: enough to tell what the work there was about. */
export const EXCERPT_CHARS = 160

/**
 * Fill the single-unit ceiling into a tool description. The value is a setting
 * (`fold.maxUnitChars`), so a prompt that pinned 40000 would go stale the moment
 * someone changes it.
 */
function withUnitLimit(text, limit) {
  const value = Number.isFinite(limit) ? String(limit) : 'the configured ceiling'
  return typeof text === 'string' ? text.split('{unitLimit}').join(value) : text
}

const outputFor = (schema) => ({ schema, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] })

/**
 * An array-typed argument the model may hand over as JSON text (review #85): a
 * stringified array is parsed; any other shape is refused with a readable error
 * instead of being read as an empty list.
 */
export function asArray(value, name) {
  if (value === undefined || value === null) return []
  if (Array.isArray(value)) return value
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      if (Array.isArray(parsed)) return parsed
    } catch {
      // fall through to the error below
    }
    throw new TaskRuleError('bad-shape', `${name} must be an array of objects; the value arrived as a string that is not a JSON array — send the array itself`)
  }
  throw new TaskRuleError('bad-shape', `${name} must be an array of objects`)
}
/** Boundary providers for patches applied to `session` right now. */
export function boundariesFor(session, tree) {
  let lastClosedEnd = -1
  for (const task of tree.tasks.values()) {
    if (task.end === undefined) continue
    const position = positionOf(session, task.end.anchorSeq)
    if (position > lastClosedEnd) lastClosedEnd = position
  }
  return {
    // `after` is a close made earlier in the same batch: the next root starts
    // after it, not after the last close the tree knew before the batch — the
    // turn's user message precedes that work.
    startBoundaryForRoot: (after) => {
      const floor = after === undefined ? lastClosedEnd : Math.max(lastClosedEnd, positionOf(session, after.anchorSeq))
      return rootStartBoundary(session, { afterPosition: floor })
    },
    startBoundaryForChild: () => lastBoundary(session),
    endBoundary: () => lastBoundary(session),
  }
}

/**
 * The real character count of a span (ADR 0021): the unit ceiling is a
 * document measure, not a token price — the foldable list and the close guard
 * must state the size the provider counts.
 */
import { charsOf } from '../units/chars.js'
export { charsOf }


function rethrow(error) {
  if (error instanceof TaskRuleError) throw new Error(`taskline: ${error.message}`)
  throw error
}

function unitView(unit) {
  return {
    unitId: unit.id,
    kind: unit.kind,
    taskId: unit.taskId,
    title: unit.title,
    excerpt: unit.excerpt ?? null,
    fromSeq: unit.fromSeq,
    toSeq: unit.toSeq,
    tokens: unit.tokens,
    chars: unit.chars ?? null,
    ...(unit.splitBy === undefined ? {} : { splitBy: unit.splitBy }),
    ...(unit.segment === undefined ? {} : { segment: unit.segment }),
  }
}

/**
 * @param deps.settingsOf() resolved settings
 * @param deps.planOf(session, tree) unit plan
 * @param deps.pressureOf(session) Promise<{ ratio, totalTokens, contextWindow } | null>
 */
export function createTaskTools(deps) {
  // One planner run per tool call. `planOf` walks the whole surface, so calling it per
  // patch (and again inside every shrink check) made a batch of N tasks cost N full
  // walks: the host stalled for seconds and unrelated API requests timed out meanwhile.
  const plans = new WeakMap()
  const planOnce = (session, tree) => {
    const cached = plans.get(tree)
    if (cached !== undefined) return cached
    const plan = deps.planOf(session, tree)
    plans.set(tree, plan)
    return plan
  }
  const taskTree = {
    name: 'task_tree',
    // Strings fixed at registration; the host re-registers when the UI language changes.
    description: texts().tools.task_tree,
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {},
    },
    output: outputFor({ type: 'object' }),
    async execute(_args, exec) {
      if (exec.agent === undefined) throw new Error('taskline: no agent for task_tree')
      const tree = buildTree(exec.agent.session)
      const summary = taskSummary(tree)
      return { openRootId: tree.openRootId, tasks: summary.tasks, tasksOmitted: summary.omitted }
    },
  }

  const taskTasks = {
    name: 'task_tasks',
    // The ceiling is a setting, so the description interpolates it: a prompt that
    // hardcoded 40000 would lie the moment fold.maxUnitChars changes.
    description: withUnitLimit(texts().tools.task_tasks, deps.settingsOf().fold?.maxUnitChars),
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        patches: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              id: { type: 'string' },
              parentTaskId: { type: 'string' },
              title: { type: 'string' },
              description: { type: 'string' },
              status: { type: 'string', enum: ['pending', 'active', 'paused', 'blocked', 'done', 'retired'] },
              done: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 },
              note: { type: 'string' },
              details: { type: 'string' },
            },
            required: [],
          },
        },
      },
      required: [],
      // A split is the model's call, not the engine's (ADR 0021): the parts are
      // contiguous, in surface order, and together cover the task span.
      splits: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            id: { type: 'string' },
            parts: {
              type: 'array',
              minItems: 2,
              maxItems: 16,
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  title: { type: 'string' },
                  fromSeq: { type: 'number' },
                  toSeq: { type: 'number' },
                  description: { type: 'string' },
                  note: { type: 'string' },
                  details: { type: 'string' },
                },
                // The engine derives a part's opening from the previous end (review
                // #89); a caller may still send fromSeq for readability.
                required: ['title', 'toSeq'],
              },
            },
          },
          required: ['id', 'parts'],
        },
      },
      // The model's own trigger for the CCR pass (review #104): the engine only
      // runs it on its own when the task cannot be split at all, so a task the
      // model decides not to split says so here instead of being refused forever.
      shrink: {
        type: 'array',
        items: { type: 'string' },
        description: 'Task ids whose large tool results should be stored (placeholders plus recall) so the task fits the single-unit ceiling. Only needed when a task cannot be split.',
      },
    },
    output: outputFor({ type: 'object' }),
    async execute(args, exec) {
      if (exec.agent === undefined) throw new Error('taskline: no agent for task_tasks')
      const session = exec.agent.session
      const settings = deps.settingsOf()
      // Reachable from the catch below: a refusal for size has to know whether a split
      // could ever satisfy the ceiling.
      let cannotSplit = () => false
      try {
        const tree = buildTree(session)
        for (const patch of asArray(args.patches, 'patches')) {
          if (patch?.fromSeq === undefined && patch?.toSeq === undefined) continue
          const from = Number(patch.fromSeq)
          const to = Number(patch.toSeq)
          const nodes = surfaceSeqs(session)
          // One plan per call: recomputing it per patch made a close of N tasks run the
          // whole planner N times — the host stalled for seconds and every other request
          // timed out while it did.
          const plan = planOnce(session, tree)
          // A task over unattributed content claims a real range: it must lie
          // inside one run the planner offers (nothing folded, protected or
          // regenerated inside it) and its ends must fall on tool-pair boundaries,
          // or the unit could not be folded whole (ADR 0021).
          const holder = plan.units.find((unit) => unit.kind === 'gap' && unit.fromSeq <= from && unit.toSeq >= to)
          if (holder === undefined) {
            throw new TaskRuleError('claim-span', `${from}–${to} is not one whole unattributed run; task_read lists the runs (see the units it offers)`)
          }
          if (!deps.isBalancedBefore(session, from)) {
            throw new TaskRuleError('claim-span', `${from}–${to} crosses a tool call and its result; move the boundary onto a tool-pair edge (task_read lists each turn's seqs)`)
          }
        }
        const patchList = asArray(args.patches, 'patches')
        // A close or a split of a task over the ceiling first stores the task's
        // large tool results the way CCR does (placeholder + recall keeps the
        // original): the unit shrinks below the ceiling without anyone drawing a
        // boundary, and a task full of parallel reads becomes closable (review #104).
        // The ceiling policy: a task that can be split is left to the split path —
        // the refusal names the boundaries. Only a task the planner reports as
        // unsplittable (one message, no cut point) is stored automatically;
        // anything else is the model's call through `shrink`.
        const shrunk = []
        const shrinkOf = (id) => {
          if (typeof deps.shrinkUnit !== 'function') {
            shrunk.push({ id, replaced: 0, reason: 'no store pass is wired in this profile' })
            return
          }
          const done = deps.shrinkUnit(session, id, settings.fold.maxUnitChars)
          if (done !== null && done !== undefined) shrunk.push({ id, ...done })
        }
        const splittable = new Map()
        for (const entry of planOnce(session, tree).oversized ?? []) {
          if (typeof entry.taskId === 'string' && entry.taskId !== '') splittable.set(entry.taskId, entry.splittable !== false)
        }
        // Whether a task can be divided at all, measured over the span the close check
        // uses — the planner's per-chunk flag is not the same question. One step bigger
        // than the ceiling leaves no legal partition whatever boundary is chosen.
        cannotSplit = (id) => {
          const task = tree.tasks.get(id)
          if (task === undefined) return false
          const nodes = surfaceSeqs(session)
          const from = positionOf(session, task.start?.anchorSeq, 'start')
          const to = positionOf(session, task.end?.anchorSeq ?? nodes[nodes.length - 1])
          if (from < 0 || to < from) return false
          for (let position = from; position <= to; position += 1) {
            if (charsOf(session)(nodes[position], nodes[position]) > settings.fold.maxUnitChars) return true
          }
          return false
        }
        /**
         * The node that stands for a seq now: a boundary read before a store pass or
         * an automatic fold is shadowed by its replacement. Null when nothing does.
         */
        const relocateBoundary = (surface, seq) => {
          if (surface === undefined || !Array.isArray(surface.nodes)) return seq
          let current = Number(seq)
          const seen = new Set()
          for (; ;) {
            if (surface.nodes.includes(current)) return current
            const next = surface.shadow?.[current]
            if (next === undefined || seen.has(next)) return null
            seen.add(next)
            current = Number(next)
          }
        }
        const autoShrink = (id) => {
          // Absent from the oversized list means it fits already; a task that can be
          // divided is left to the split path (the refusal names the boundaries); one
          // that cannot is stored, because no split could ever satisfy the ceiling.
          if (splittable.get(id) === true && !cannotSplit(id)) return
          if (splittable.get(id) === undefined && !cannotSplit(id)) return
          shrinkOf(id)
        }
        for (const patch of patchList) {
          const id = typeof patch?.id === 'string' ? patch.id : null
          if (id === null) continue
          if (patch?.status !== 'done' && patch?.status !== 'retired') continue
          autoShrink(id)
        }
        for (const request of asArray(args.splits, 'splits')) {
          if (typeof request?.id === 'string') autoShrink(request.id)
        }
        for (const id of asArray(args.shrink, 'shrink')) {
          if (typeof id === 'string') shrinkOf(id)
        }
        const events = patchList.length > 0
          ? planPatches(tree, patchList, {
            atSeq: session.seq,
            maxDepth: settings.nesting.maxDepth,
            maxUnitChars: settings.fold.maxUnitChars,
            // What the task itself owns: a sub-task's range belongs to that sub-task and
            // is folded there, so a parent whose children cover its span is not sized by
            // the span. This is the same set of runs the split planner tiles.
            ownCharsOf: (id) => {
              const unit = (planOnce(session, tree).units ?? []).find((entry) => entry.taskId === id)
              return unit === undefined ? Number.NaN : Number(unit.chars)
            },
            toPosition: (seq) => positionOf(session, Number(seq), 'start'),
            seqAt: (position) => surfaceSeqs(session)[position],
            // Two call shapes: (taskId, closeEndSeq?) from the close check and
            // (fromSeq, toSeq) from a claim. An open task has no `end` in the tree,
            // so the close check passes the boundary it would write (review #81).
            unitCharsOf: (idOrFrom, maybeTo) => {
              const to = Number(maybeTo)
              if (typeof idOrFrom === 'number' || /^\d+$/.test(String(idOrFrom))) {
                return Number.isFinite(to) ? charsOf(session)(Number(idOrFrom), to) : 0
              }
              const task = tree.tasks.get(String(idOrFrom))
              const from = Number(task?.start?.anchorSeq)
              if (!Number.isFinite(from)) return 0
              const end = Number.isFinite(to) ? to : Number(task?.end?.anchorSeq)
              return Number.isFinite(end) ? charsOf(session)(from, end) : 0
            },
            ...boundariesFor(session, tree),
          })
          : []
        for (const event of events) appendEvent(session, event)
        // Splits are events of their own (ADR 0021): they land in `applied` and
        // `changes` too, or a successful split would read as a no-op (review #85).
        const splitEvents = []
        // What each split created, so the model reads the new subtask ids from the
        // result instead of deriving them from the naming rule (review #96).
        const splitParts = []
        // A split is its own event (ADR 0021): the model draws the boundary, the
        // engine only checks that the parts are contiguous and within the ceiling.
        for (const request of asArray(args.splits, 'splits')) {
          const id = String(request?.id)
          // The seqs the model may END a part at, off the same step list task_read
          // shows: nothing is guessed, and a refusal can name the candidates.
          const usableEnds = (id) => {
            const visible = surfaceSeqs(session)
            const plan = planOnce(session, tree)
            const task = tree.tasks.get(id)
            const unit = plan.units.find((entry) => entry.id === id)
              ?? (plan.oversized ?? []).find((entry) => entry.taskId === id || (entry.kind === 'gap' && `gap-${entry.fromSeq}` === id))
            const fromSeq = Number(unit?.fromSeq ?? task?.start?.anchorSeq)
            // Only inside the unit being split: a seq past its end is not the model's
            // to name, and offering the rest of the surface sent it into refusals
            // (usable end seqs came back with unrelated seqs from other tasks).
            const toSeq = Number(task?.end?.anchorSeq ?? unit?.toSeq ?? visible[visible.length - 1])
            // The range is [start, end] of the unit IN SURFACE POSITIONS. A raw seq is an
            // identity: an anchor a fold or a store pass replaced has to be relocated, or
            // the candidates start before the unit and every one of them is refused.
            const from = positionOf(session, fromSeq, 'start')
            const to = positionOf(session, toSeq)
            if (from < 0) return []
            const last = to < from ? visible.length - 1 : to
            const ends = []
            for (let position = from; position <= last; position += 1) {
              const seq = visible[position]
              if (deps.isBalancedAfter(session, seq)) ends.push(seq)
            }
            // The unit's own end is not always a balanced point (a closed task ends
            // on the message that closed it): the last part may end there anyway,
            // so offer it even when the scan picked something else.
            const ownEnd = Number(task?.end?.anchorSeq ?? unit?.toSeq)
            if (Number.isFinite(ownEnd) && (ends.length === 0 || ends[ends.length - 1] !== ownEnd)) ends.push(ownEnd)
            // A long unit has more boundaries than fit in one refusal: sample
            // them evenly instead of keeping only the first dozen — a task whose
            // tail is what overflows could never be named otherwise (review #107).
            if (ends.length <= 40) return ends
            const sampled = []
            const step = Math.ceil(ends.length / 40)
            for (let index = 0; index < ends.length; index += step) sampled.push(ends[index])
            if (sampled[sampled.length - 1] !== ends[ends.length - 1]) sampled.push(ends[ends.length - 1])
            return sampled
          }
          const nodes = surfaceSeqs(session)
          // A run of unattributed conversation divides too (ADR 0021): its unit
          // carries the span, and the parts stay gaps.
          if (id.startsWith('gap-')) {
            const plan = planOnce(session, tree)
            // An oversized run is not offered as a unit (review #83): it waits in
            // `oversized` for exactly this split, so look there too.
            const unit = plan.units.find((entry) => entry.id === id)
              ?? (plan.oversized ?? []).find((entry) => entry.kind === 'gap' && `gap-${entry.fromSeq}` === id)
            if (unit === undefined) throw new TaskRuleError('unknown-unit', `unknown or no longer foldable run ${id}; task_read lists the runs`)
            const parts = asArray(request?.parts, 'splits[].parts')
            const position = (seq) => nodes.indexOf(seq)
            const normalized = []
            for (const [index, rawPart] of parts.entries()) {
              // Only the end is the model's to name (review #89); accept the field
              // names models actually send, and say what is missing instead of
              // echoing `undefined` back (review #106). The arguments arrive
              // deep-frozen, so normalise a copy rather than writing the original.
              const part = rawPart !== null && typeof rawPart === 'object' ? { ...rawPart } : {}
              const end = [part.toSeq, part.endSeq, part.seq].map(Number).find((value) => Number.isFinite(value))
              if (end === undefined) {
                const candidates = usableEnds(id)
                throw new TaskRuleError('split-span', `part ${index + 1} has no ending seq: give each part a "toSeq" (for example { title: "A", toSeq: ${candidates[0] ?? '…'} }); usable end seqs: ${candidates.join(', ') || 'none in the visible span'}`)
              }
              part.toSeq = end
              if (position(Number(part.toSeq)) < 0) {
                throw new TaskRuleError('split-span', `part ending at ${String(part.toSeq)} is not a surface seq; task_read lists the steps with their seqs`)
              }
              normalized.push(part)
            }
            let gapEvent
            try {
              gapEvent = planGapSplit(id, normalized, {
                atSeq: session.seq,
                gapFromSeq: unit.fromSeq,
                gapToSeq: unit.toSeq,
                maxUnitChars: settings.fold.maxUnitChars,
                charsOf: charsOf(session),
                // One coordinate: positions for every comparison, seqs only on the way in
                // and out; `positionOf` relocates a boundary a fold or store pass replaced.
                toPosition: (seq) => positionOf(session, Number(seq), 'start'),
                seqAt: (position) => nodes[position],
                isBalancedBefore: (seq) => deps.isBalancedBefore(session, seq),
                isBalancedAfter: (seq) => deps.isBalancedAfter(session, seq),
              })
            } catch (error) {
              if (!(error instanceof TaskRuleError)) throw error
              throw new TaskRuleError(error.code ?? 'split-reject', `${error.message}; usable end seqs: ${usableEnds(id).join(', ') || 'none in the visible span'}`)
            }
            appendEvent(session, gapEvent)
            splitEvents.push(gapEvent)
            for (const part of (gapEvent.parts ?? [])) {
              splitParts.push({ id: `gap-${part.fromSeq}`, title: part.title, fromSeq: part.fromSeq, toSeq: part.toSeq })
            }
            continue
          }
          // A boundary read earlier may have moved since: a store pass or an
          // automatic fold replaces nodes, so the seq the model saw is now shadowed.
          // Follow the surface's own shadow chain to the node that stands for it.
          const surfaceNow = surfaceFor(session)
          const parent = tree.tasks.get(id)
          // An open task's span ends where the surface ends now; its remaining
          // work starts right after the last part (planSplit splits it there).
          const openEnd = parent.end === undefined ? nodes[nodes.length - 1] : undefined
          const position = openEnd === undefined ? -1 : positionOf(session, openEnd)
          const parts = asArray(request?.parts, 'splits[].parts')
          const normalized = []
          for (const [index, rawPart] of parts.entries()) {
            const part = rawPart !== null && typeof rawPart === 'object' ? { ...rawPart } : {}
            const end = [part.toSeq, part.endSeq, part.seq].map(Number).find((value) => Number.isFinite(value))
            if (end === undefined) {
              const candidates = usableEnds(id)
              throw new TaskRuleError('split-span', `part ${index + 1} has no ending seq: give each part a "toSeq" (for example { title: "A", toSeq: ${candidates[0] ?? '…'} }); usable end seqs: ${candidates.join(', ') || 'none in the visible span'}`)
            }
            const relocated = relocateBoundary(surfaceNow, Number(part.toSeq))
            if (relocated === null) {
              // Say where the seq actually is: on a surface whose order does not follow
              // seq numbers, "before it starts at" without a position reads like a bug.
              const at = positionOf(session, Number(part.toSeq))
              const where = at < 0 ? 'is no longer on the surface and nothing stands for it' : `sits at surface position ${at}, outside this unit`
              throw new TaskRuleError('split-span', `part ending at ${String(part.toSeq)} ${where}; usable end seqs: ${usableEnds(id).join(', ') || 'none in the visible span'}`)
            }
            // Say so when the boundary moved: the model must not think its seq was used verbatim.
            if (relocated !== Number(part.toSeq)) part.relocatedFrom = Number(part.toSeq)
            part.toSeq = relocated
            normalized.push(part)
          }
          let event
          try {
            event = planSplit(tree, String(request?.id), normalized, {
              atSeq: session.seq,
              maxUnitChars: settings.fold.maxUnitChars,
              charsOf: charsOf(session),
              toPosition: (seq) => positionOf(session, Number(seq), 'start'),
              seqAt: (position) => nodes[position],
              isBalancedBefore: (seq) => deps.isBalancedBefore(session, seq),
              isBalancedAfter: (seq) => deps.isBalancedAfter(session, seq),
              // A split may name one run of a task: a closed parent whose children cut its
              // span into runs cannot be divided from its own edges, so the caller names the
              // run and the parts tile only that run.
              ...(request?.range === undefined || request?.range === null ? {} : { range: { fromSeq: Number(request.range.fromSeq), toSeq: Number(request.range.toSeq) } }),
              ...(openEnd === undefined ? {} : { openEndSeq: openEnd }),
            })
          } catch (error) {
            if (!(error instanceof TaskRuleError)) throw error
            throw new TaskRuleError(error.code ?? 'split-reject', `${error.message}; usable end seqs: ${usableEnds(id).join(', ') || 'none in the visible span'}`)
          }
          appendEvent(session, event)
          splitEvents.push(event)
          for (const [index, part] of (event.parts ?? []).entries()) {
            splitParts.push({ id: `${id}.${index + 1}`, title: part.title, fromSeq: part.fromSeq, toSeq: part.toSeq })
          }
        }
        const next = buildTree(session)
        // The result is about what this call did: the touched tasks plus whatever is
        // open. Closed history stays out (counted) — a write must not cost a task list.
        const summary = taskSummary(next, { touch: events.map((event) => event.id ?? event.task?.id ?? ''), limit: 0 })
        return {
          applied: [...events, ...splitEvents].map((event) => `${event.op}:${event.id ?? event.task?.id ?? (event.gapFromSeq === undefined ? '' : `gap-${event.gapFromSeq}`)}`),
          // What each patch changed, so cards can name the action from the result alone
          // (the result-phase tool block carries no arguments).
          changes: [...events, ...splitEvents].map((event) => ({
            op: event.op,
            id: event.id ?? event.task?.id ?? (event.gapFromSeq === undefined ? null : `gap-${event.gapFromSeq}`),
            ...(event.changes === undefined ? {} : { fields: Object.keys(event.changes) }),
            ...(event.status === undefined ? {} : { status: event.status }),
          })),
          openRootId: next.openRootId,
          ...(splitParts.length === 0 ? {} : { splits: splitParts }),
          // A close or split that only fit the ceiling because large results were
          // stored says so: otherwise the ceiling never appears to have been hit.
          ...(shrunk.length === 0 ? {} : { shrunk }),
          tasks: summary.tasks,
          tasksOmitted: summary.omitted,
        }
      } catch (error) {
        // A close refused for size on a task that cannot be divided at all: name the
        // pass that does work instead of asking for a split that can never satisfy it.
        if (error instanceof TaskRuleError && error.code === 'unit-too-large') {
          const id = /task (t-[\w.]+) spans/.exec(error.message)?.[1]
          if (id !== undefined && cannotSplit(id)) {
            throw new Error(`taskline: ${error.message}. This task cannot be split either: one of its steps is over the ceiling on its own. Call task_tasks({ shrink: ["${id}"] }) instead — its large tool results become placeholders and recall brings them back.`)
          }
        }
        rethrow(error)
      }
    },
  }

  const taskRead = {
    name: 'task_read',
    description: texts().tools.task_read,
    // `offset` pages a unit's step list: a unit may hold more steps than one page
    // shows, and a step the model cannot see is a split boundary it cannot name.
    parameters: { type: 'object', additionalProperties: false, properties: { unitId: { type: 'string' }, offset: { type: 'number' } } },
    output: outputFor({ type: 'object' }),
    async execute(args, exec) {
      if (exec.agent === undefined) throw new Error('taskline: no agent for task_read')
      const session = exec.agent.session
      const tree = buildTree(session)
      const plan = planOnce(session, tree)
      const summary = taskSummary(tree)
      // One unit on demand: its turn list, so the model can draw split parts by
      // seq without guessing (ADR 0021). The engine never cuts a unit itself.
      if (typeof args?.unitId === 'string' && args.unitId.length > 0) {
        const nodes = surfaceSeqs(session)
        const { turns } = turnLayout(session)
        // A unit by its name; an oversized unit or a task that is not foldable yet
        // (open, or closed but waiting for a split) answers too — both are exactly
        // what the model needs the turn list for (review #82).
        const oversizedList = plan.oversized ?? []
        // A name may come in three shapes: the id itself, the id with a seq tail
        // (`t-151#10022`, an old alias), and a gap unit's `gap-<seq>`. All resolve
        // through the oversized list first: an oversized unit is not in the index,
        // and a bare seq tail can otherwise land on an unrelated re-fold group
        // (review #103).
        const baseId = String(args.unitId).includes('#') ? String(args.unitId).split('#')[0] : String(args.unitId)
        const oversizedEntry = oversizedList.find((entry) => (entry.taskId === null ? `gap-${entry.fromSeq}` : entry.taskId) === baseId)
        const unit = oversizedEntry === undefined ? unitIndex(plan).get(args.unitId) : undefined
        const task = unit === undefined && oversizedEntry === undefined ? tree.tasks.get(baseId) : undefined
        if (unit === undefined && oversizedEntry === undefined && task === undefined) {
          return { unitId: args.unitId, found: false, units: plan.units.slice(0, UNITS_LIMIT).map(unitView), oversized: oversizedList.slice(0, UNITS_LIMIT) }
        }
        // The range shown, and the range the split check covers, come from one
        // place (review #88): an oversized entry's own (relocated) span first —
        // the task's anchors may already have been replaced by a fold, in which
        // case indexOf answers -1 and every list below comes out empty (#103) —
        // then the task's span, then the unit's.
        const spanTaskId = oversizedEntry?.taskId ?? unit?.taskId ?? task?.id ?? null
        const spanTask = spanTaskId === null ? undefined : tree.tasks.get(spanTaskId)
        const span = oversizedEntry !== undefined
          ? { fromSeq: Number(oversizedEntry.fromSeq), toSeq: Number(oversizedEntry.toSeq) }
          : spanTask !== undefined
            ? {
              fromSeq: Number(spanTask.start?.anchorSeq),
              toSeq: Number.isFinite(Number(spanTask.end?.anchorSeq)) ? Number(spanTask.end.anchorSeq) : nodes[nodes.length - 1],
            }
            : (unit ?? oversizedEntry)
        // A task's own anchors leave the surface once earlier history is folded:
        // relocate them the way every other reader does, or the whole unit reads
        // as empty (its start seq is inside an earlier checkpoint).
        const fromPos = positionOf(session, span.fromSeq, 'start')
        const toPos = positionOf(session, span.toSeq)
        const rows = []
        const start = Math.min(fromPos, toPos)
        const end = Math.max(fromPos, toPos)
        for (let position = start; position <= end && position >= 0; position += 1) {
          const turn = turns[position] ?? null
          const size = plan.tokens?.[position] ?? 0
          const last = rows[rows.length - 1]
          if (last !== undefined && last.turn === turn) {
            last.toSeq = nodes[position]
            last.tokens += size
            last.messages += 1
          } else {
            rows.push({ turn, fromSeq: nodes[position], toSeq: nodes[position], tokens: size, messages: 1 })
          }
        }
        const steps = []
        let cumulative = 0
        for (let position = start; position <= end && position >= 0; position += 1) {
          const seq = nodes[position]
          const event = eventAt(session, seq)
          const size = messageText(event).length
          cumulative += size
          steps.push({
            seq,
            kind: event?.type === 'tool/result' ? 'tool' : event?.type === 'user/message' ? 'user' : event?.type === 'assistant/message' ? 'assistant' : 'row',
            chars: size,
            cumulativeChars: cumulative,
            // The one coordinate every boundary is chosen in: this step's index on the
            // surface. Seqs are identities and their numbers do not follow the surface,
            // so a caller that picks a boundary by looking at seqs picks the wrong node.
            position,
            // Whether a split may END here (review #105): a step whose end leaves a
            // tool call without its result cannot be a boundary; the split check
            // refuses it, so the list says so up front.
            ...(typeof deps.isBalancedAfter === 'function' ? { canCut: deps.isBalancedAfter(session, seq) } : {}),
            excerpt: (plan.excerptAt?.(position, position) ?? '').replace(/^「|」$/g, '').slice(0, EXCERPT_CHARS),
          })
        }
        const unitLimit = deps.settingsOf().fold?.maxUnitChars
        // The seqs a split may END a part at, at the top of the answer: the model
        // copies one instead of guessing a boundary (review #105).
        const boundaries = steps.filter((step) => step.canCut !== false).map((step) => step.seq)
        // One char count for both surfaces (review #91): computed here, over the
        // same range the split check covers.
        const chars = charsOf(session)(span.fromSeq, span.toSeq)
        return {
          unitId: args.unitId,
          boundaries,
          found: true,
          kind: span.kind ?? unit?.kind ?? 'task',
          taskId: spanTaskId ?? span.taskId ?? unit?.taskId ?? null,
          title: spanTask?.title ?? span.title ?? unit?.title ?? task?.title ?? '',
          fromSeq: span.fromSeq,
          toSeq: span.toSeq,
          tokens: Number.isFinite(unit?.tokens) ? unit.tokens : null,
          chars: Number.isFinite(chars) ? chars : null,
          ...(Number.isFinite(unitLimit) ? { unitLimit } : {}),
          ...(Number.isFinite(chars) && Number.isFinite(unitLimit) && chars > unitLimit ? { oversized: true } : {}),
          turns: rows.slice(0, 40),
          turnsOmitted: Math.max(0, rows.length - 40),
          // Steps, one page at a time (review #97): an omitted step is a boundary the
          // model cannot name, so the list pages instead of being capped silently.
          ...(() => {
            const stepOffset = Number.isSafeInteger(args?.offset) && args.offset > 0 ? args.offset : 0
            const page = steps.slice(stepOffset, stepOffset + STEP_PAGE)
            const next = stepOffset + STEP_PAGE < steps.length ? stepOffset + STEP_PAGE : null
            // The seqs a split may END a part at, straight off the same page: the
            // model copies one instead of guessing and being refused (review #105).
            const boundaries = page.filter((step) => step.canCut !== false).map((step) => step.seq)
            return {
              steps: page,
              stepsTotal: steps.length,
              boundaries,
              ...(stepOffset > 0 ? { offset: stepOffset } : {}),
              ...(next === null ? {} : { nextOffset: next, stepsOmitted: steps.length - next }),
            }
          })(),
        }
      }
      return {
        openRootId: tree.openRootId,
        tasks: summary.tasks,
        tasksOmitted: summary.omitted,
        pressure: await deps.pressureOf(session),
        // Oldest first, bounded: the nudge asks for the oldest units, and a later read lists the rest.
        units: plan.units.slice(0, UNITS_LIMIT).map(unitView),
        unitsOmitted: Math.max(0, plan.units.length - UNITS_LIMIT),
        refoldGroups: plan.refoldGroups.slice(0, UNITS_LIMIT).map(unitView),
        // Each row names the unit and its span, so recall can target it without a search.
        folds: tree.folds.slice(-FOLDS_LIMIT).map((fold) => ({ unitId: fold.unitId, title: fold.title, kind: fold.kind, fromSeq: fold.fromSeq, toSeq: fold.toSeq, by: fold.by, tokens: fold.tokens, atSeq: fold.atSeq })),
        foldsOmitted: Math.max(0, tree.folds.length - FOLDS_LIMIT),
        recalls: tree.recalls.slice(-5).map((recall) => ({ unitId: recall.unitId, query: recall.query, atSeq: recall.atSeq })),
        nudges: tree.nudges.slice(-3),
        // Tasks over the unit ceiling: foldable only after the model splits them (ADR 0021).
        oversized: (plan.oversized ?? []).map((entry) => ({
          ...entry,
          chars: charsOf(session)(entry.fromSeq, entry.toSeq),
        })),
        unitLimit: deps.settingsOf().fold?.maxUnitChars,
      }
    },
  }

  return [taskTree, taskTasks, taskRead]
}
