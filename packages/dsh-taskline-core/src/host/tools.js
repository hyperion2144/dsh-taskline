/**
 * Model-facing task tools (timeline-shaped): task_tree, task_tasks, task_read.
 *
 * Every write goes through `planPatches`, so the hard rules (explicit creation
 * only, one open root, nothing closes without an explicit close) hold no matter
 * what the caller sends.
 */
import { lastBoundary, positionOf, rootStartBoundary } from '../attribution/index.js'
import { TaskRuleError, foldTaskEvents, planPatches } from '../model/index.js'
import { appendEvent, readEvents } from '../records.js'
import { texts } from './i18n.js'
import { taskSummary } from './summary.js'

/** How many foldable units one read lists; the rest are counted. */
export const UNITS_LIMIT = 20
/** How many fold records one read lists (newest); the rest are counted. */
export const FOLDS_LIMIT = 20

const outputFor = (schema) => ({ schema, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] })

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
  }
}

/**
 * @param deps.settingsOf() resolved settings
 * @param deps.planOf(session, tree) unit plan
 * @param deps.pressureOf(session) Promise<{ ratio, totalTokens, contextWindow } | null>
 */
export function createTaskTools(deps) {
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
      const tree = foldTaskEvents(readEvents(exec.agent.session))
      const summary = taskSummary(tree)
      return { openRootId: tree.openRootId, tasks: summary.tasks, tasksOmitted: summary.omitted }
    },
  }

  const taskTasks = {
    name: 'task_tasks',
    description: texts().tools.task_tasks,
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
      required: ['patches'],
    },
    output: outputFor({ type: 'object' }),
    async execute(args, exec) {
      if (exec.agent === undefined) throw new Error('taskline: no agent for task_tasks')
      const session = exec.agent.session
      const settings = deps.settingsOf()
      try {
        const tree = foldTaskEvents(readEvents(session))
        const events = planPatches(tree, args.patches ?? [], {
          atSeq: session.seq,
          maxDepth: settings.nesting.maxDepth,
          ...boundariesFor(session, tree),
        })
        for (const event of events) appendEvent(session, event)
        const next = foldTaskEvents(readEvents(session))
        // The result is about what this call did: the touched tasks plus whatever is
        // open. Closed history stays out (counted) — a write must not cost a task list.
        const summary = taskSummary(next, { touch: events.map((event) => event.id ?? event.task?.id ?? ''), limit: 0 })
        return {
          applied: events.map((event) => `${event.op}:${event.id ?? event.task?.id ?? ''}`),
          // What each patch changed, so cards can name the action from the result alone
          // (the result-phase tool block carries no arguments).
          changes: events.map((event) => ({
            op: event.op,
            id: event.id ?? event.task?.id ?? null,
            ...(event.changes === undefined ? {} : { fields: Object.keys(event.changes) }),
            ...(event.status === undefined ? {} : { status: event.status }),
          })),
          openRootId: next.openRootId,
          tasks: summary.tasks,
          tasksOmitted: summary.omitted,
        }
      } catch (error) {
        rethrow(error)
      }
    },
  }

  const taskRead = {
    name: 'task_read',
    description: texts().tools.task_read,
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: outputFor({ type: 'object' }),
    async execute(_args, exec) {
      if (exec.agent === undefined) throw new Error('taskline: no agent for task_read')
      const session = exec.agent.session
      const tree = foldTaskEvents(readEvents(session))
      const plan = deps.planOf(session, tree)
      const summary = taskSummary(tree)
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
      }
    },
  }

  return [taskTree, taskTasks, taskRead]
}
