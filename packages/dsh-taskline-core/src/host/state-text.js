/**
 * The per-step task-state text: pure, so the wording is unit-tested without the
 * DSH runtime. Injected as a decision message (see host/index.js). `t` is the
 * host text dictionary (host/i18n.js) in the current language.
 */
import { isOpenStatus, isStartedStatus } from '../model/index.js'

export function taskStateText(tree, { legacy = false, notes = [], hidden = [], t }) {
  const tasks = tree.order.map((id) => tree.tasks.get(id))
  const open = tasks.filter((task) => isOpenStatus(task.status))
  const started = open.filter((task) => isStartedStatus(task.status))
  const planned = open.filter((task) => task.status === 'pending')
  // Folded summaries the model can no longer see (a rewind removed them):
  // the content is recoverable with recall, so it is named, not mourned.
  const hiddenLines = hidden.length > 0
    ? [`${t.state.hiddenSummaries}\n${hidden.map((fold) => `- ${fold.unit.id}: ${fold.unit.title ?? ''}`).join('\n')}`]
    : []
  const changes = notes.length > 0
    ? [`${t.state.changesHeading}\n${notes.map((note) => `- ${note}`).join('\n')}`, ...hiddenLines]
    : hiddenLines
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
