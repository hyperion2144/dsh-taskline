/**
 * A pause or a continue the user asks for from the sidebar (ADR 0011).
 *
 * The sidebar does not write the status itself: the request is recorded, handed
 * to the model (steering while it runs, a turn while it is idle — the way
 * Timeline's work controls read), and the model applies it at its next safe
 * checkpoint with task_tasks. A pause with nothing else asked for ends the turn
 * there; that is how the session stops "at the right moment". The request is
 * settled by the task's status moving (model/fold.js), not by anything here.
 *
 * Pure: works on the folded tree and the clock it is given.
 */
import { REQUEST_ACTIONS } from '../model/events.js'
import { requestable } from '../model/rules.js'
import { requestTarget } from '../model/fold.js'
import { fill, texts } from './i18n.js'

/** How long a waiting request keeps the same one from being sent again. */
export const REQUEST_WAIT_MS = 2 * 60000

/**
 * Plan the control request the sidebar asked for.
 * @param tree the folded task tree
 * @param payload { action: 'pause' | 'resume', id }
 * @param options.now wall clock in milliseconds
 * @param options.t host texts
 * @param options.fill the template filler (tests pass a plain one)
 * @returns { ok: true, value: { event, message, waiting } } — `event` to record,
 *   `message` to hand the model, `waiting` an earlier request on the same task
 *   that is still within its window (nothing new is recorded then) — or
 *   { ok: false, error }
 */
export function planControl(tree, payload, { now = Date.now(), t = texts(), fill: fillTemplate = fill } = {}) {
  const action = payload?.action
  if (!REQUEST_ACTIONS.includes(action)) {
    return { ok: false, error: { code: 'taskline/bad-request', message: `unknown request action ${String(action)}`, details: {} } }
  }
  const task = tree.tasks.get(String(payload?.id ?? ''))
  if (task === undefined) {
    return { ok: false, error: { code: 'taskline/unknown-task', message: `unknown task ${String(payload?.id ?? '')}`, details: {} } }
  }
  const target = requestTarget(action)
  if (!requestable(action, task.status)) {
    return { ok: false, error: { code: 'taskline/not-requestable', message: `cannot ${action} task ${task.id}: it is ${task.status}`, details: {} } }
  }
  // A request still waiting on this task is not sent again within the window:
  // the model handles the first one after its current step.
  const waiting = tree.requests.find((entry) => entry.id === task.id && entry.outcome === 'pending' && now - (entry.at ?? 0) < REQUEST_WAIT_MS)
  if (waiting !== undefined) return { ok: true, value: { waiting, event: null, message: null } }
  const event = { op: 'request', id: task.id, action, text: t.control[action], at: now, source: 'sidebar' }
  return { ok: true, value: { waiting: null, event, message: controlMessage(task, action, t, fillTemplate) } }
}

/** The message the model reads: what it is about, what to do, how the user sees it. */
export function controlMessage(task, action, t = texts(), fillTemplate = fill) {
  return [t.control.title, fillTemplate(t.control.task, { title: task.title, id: task.id, status: task.status }), t.control[action], t.control.reply].join('\n\n')
}
