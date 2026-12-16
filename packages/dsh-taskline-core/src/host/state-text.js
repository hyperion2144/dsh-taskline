/**
 * The per-step task-state text: pure, so the wording is unit-tested without the
 * DSH runtime. Injected as a decision message (see host/index.js). `t` is the
 * host text dictionary (host/i18n.js) in the current language.
 */
import { isOpenStatus, isStartedStatus } from '../model/index.js'

export function taskStateText(tree, { legacy = false, notes = [], hidden = [], t, timeline = true }) {
  const tasks = tree.order.map((id) => tree.tasks.get(id))
  const open = tasks.filter((task) => isOpenStatus(task.status))
  const started = open.filter((task) => isStartedStatus(task.status))
  const planned = open.filter((task) => task.status === 'pending')
  // Folded summaries the model can no longer see (a rewind removed them):
  // the content is recoverable with recall, so it is named, not mourned.
  const hiddenLines = hidden.length > 0
    ? [`${t.state.hiddenSummaries}\n${hidden.map((fold) => `- ${fold.unit.id}: ${fold.unit.title ?? ''}`).join('\n')}`]
    : []
  // A pause or continue the user asked for and the model has not applied yet:
  // listed every step until the task's status moves (ADR 0011).
  const waiting = (tree.requests ?? []).filter((request) => request.outcome === 'pending')
  const requestLines = waiting.length > 0
    ? [`${t.state.requests}\n${waiting.map((request) => `- ${request.id}: ${t.control.names[request.action] ?? request.action}`).join('\n')}`]
    : []
  // The 0.3.0 discipline (ADR timeline): Timeline lets several leaves go active
  // at once; when the derived tree still carries more than one, name them —
  // their spans overlap, so folding cannot attribute them separately.
  const activeLeaves = tasks.filter((task) => task.status === 'active' && !tasks.some((other) => other.parent === task.id))
  const discipline = activeLeaves.length >= 2
    ? [t.state.discipline.replaceAll('{count}', String(activeLeaves.length)).replaceAll('{ids}', activeLeaves.map((task) => task.id).join(', '))]
    : []
  // Degraded mode (ADR timeline §6.6): without the Timeline service the tree
  // holds no derived tasks, so every conversation is a gap. Said once per
  // state text so the model knows why the task rules below do not apply.
  const degraded = timeline ? [] : [t.state.timelineAbsent]
  const changes = [...degraded, ...discipline, ...requestLines, ...(notes.length > 0
    ? [`${t.state.changesHeading}\n${notes.map((note) => `- ${note}`).join('\n')}`]
    : []), ...hiddenLines]
  // With Timeline on, the plan snapshot Timeline injects already lists the
  // tasks (ADR timeline §6.3 layer 2): this text only carries the violations,
  // the pending user requests and the fold notes — never a task list, and
  // never a task_tasks hint the Timeline mode has no tool for.
  if (timeline) {
    const lines = [...changes]
    lines.push(t.state.closingTimeline)
    return lines.join('\n')
  }
  if (started.length > 0 || planned.length > 0) {
    const lines = [...changes]
    if (started.length > 0) lines.push(`${t.state.started}\n${started.map((task) => `- ${task.id}: ${task.title} [${task.status}]`).join('\n')}`)
    if (planned.length > 0) {
      lines.push(`${t.state.planned}\n${planned.map((task) => `- ${task.id}: ${task.title}`).join('\n')}\n${t.state.plannedHint}`)
    }
    lines.push(t.state.closing)
    return lines.join('\n')
  }
  const closed = tasks.slice(-5)
  if (closed.length === 0 && changes.length > 0) {
    return [...changes, legacy ? t.state.noTasksLegacy : t.state.noTasks].join('\n')
  }
  if (closed.length === 0) {
    return legacy ? `${t.state.noTasksLegacy} ${t.state.createHint}` : `${t.state.noTasks} ${t.state.createHint}`
  }
  return `${legacy ? t.state.noOpenTaskLegacy : t.state.noOpenTask}\n${t.state.recent}\n${closed.map((task) => `- ${task.id}: ${task.title} [${task.status}]`).join('\n')}`
}

/**
 * The last task-state row the harness recorded for this session, and the state
 * text it carried without its sidebar notes (`source.state`). The row a restart
 * left behind stands in for the memory of what was injected (review #77); a row
 * a fold took off the surface is no memory at all, so its text reads as gone.
 * @param events the session log, in order
 * @param onSurface whether a seq is still on the surface (default: yes)
 * @returns `{ seq, base }`, `base` undefined once the row is folded; undefined as a whole before the first row
 */
export function lastStateRow(events, onSurface = () => true) {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    const source = event?.data?.source
    if (event?.type !== 'user/message' || source?.kind !== 'taskline' || source.form !== 'snapshot') continue
    return { seq: event.seq, base: onSurface(event.seq) ? source.state : undefined }
  }
  return undefined
}

/**
 * Whether a task-state row is due at this step, decided the way the harness
 * admits its runtime context (`agent-loop/src/runtime-context.ts`): at every
 * step, a row goes in when the state the model can still see is not the current
 * one — the tasks moved, a control request is waiting (ADR 0011), or the last
 * row was folded off the surface — and at the session's first step, when there
 * is nothing to see yet. A step that changed nothing gets no row; the change is
 * announced at the step it happened, not held for the next turn. Sidebar
 * changes are announced the same way. Before, the same state was repeated on
 * every turn, chit-chat included (review #77). With `everyTurn` on
 * (`state.everyTurn`), a row also goes in at every turn's opening, changed or
 * not, as the first version did.
 * @param options.opening the turn has not been answered in yet
 * @param options.changed the state text differs from what the last row on the surface carried (none yet, or folded away)
 * @param options.notes sidebar changes not announced yet
 * @param options.everyTurn the setting that asks for a row at every turn's opening
 */
export function stateRowDue({ opening, changed, notes = [], everyTurn = false }) {
  return notes.length > 0 || changed || (opening && everyTurn)
}
