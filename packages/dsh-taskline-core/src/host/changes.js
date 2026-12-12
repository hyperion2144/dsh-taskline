/**
 * Describe task changes the user made from the sidebar, for the next task-state
 * injection: the model shares the patch channel with the user, so a pause or a
 * note typed in the panel is otherwise invisible to it until it happens to read.
 * Pure: works on the taskline events alone (each stamped `source: 'sidebar'`).
 */
import { fill, texts } from './i18n.js'
import { foldTaskEvents } from '../model/index.js'

const TASK_EVENTS = new Set(['create', 'patch', 'close', 'reopen'])

function describeChange(event, before, t, fill) {
  const id = event.id ?? event.task?.id
  const task = before.tasks.get(id)
  const who = `${id ?? '?'}${task ? ` 「${task.title}」` : ''}`
  const parts = []
  switch (event.op) {
    case 'patch': {
      const changes = event.changes ?? {}
      // A change that alters nothing (resume on an active task, the same note again)
      // is not news: no line, so no automatic turn either.
      if (changes.status !== undefined && changes.status !== task?.status) parts.push(fill(t.change.status, { from: task?.status ?? '?', to: changes.status }))
      if (changes.note !== undefined && changes.note !== (task?.note ?? '')) parts.push(changes.note === '' ? t.change.noteCleared : fill(t.change.note, { text: `「${changes.note}」` }))
      if (changes.title !== undefined && changes.title !== task?.title) parts.push(fill(t.change.title, { text: `「${changes.title}」` }))
      if (changes.done !== undefined) parts.push(fill(t.change.progress, { done: changes.done[0], total: changes.done[1] }))
      if (parts.length === 0) return null
      break
    }
    case 'close':
      parts.push(fill(t.change.status, { from: task?.status ?? '?', to: event.status }))
      break
    case 'reopen':
      parts.push(fill(t.change.status, { from: task?.status ?? '?', to: 'active' }))
      break
    case 'create':
      return fill(t.change.created, { task: who })
    default:
      return null
  }
  return fill(t.change.updated, { task: who, parts: parts.join('; ') })
}

/**
 * @param events taskline events in log order (with `seq`)
 * @param options.since only changes after this seq
 * @returns lines, one per change, in log order; the tree before each change
 *   is folded from the events ahead of it, so "from" statuses are exact.
 */
export function describeSidebarChanges(events, { since = 0, t = texts(), fill: fillTemplate = fill } = {}) {
  const lines = []
  const accepted = []
  for (const event of events) {
    if (!TASK_EVENTS.has(event?.op)) continue
    if (event.source === 'sidebar' && (event.seq ?? 0) > since) {
      const line = describeChange(event, foldTaskEvents(accepted), t, fillTemplate)
      if (line !== null) lines.push(line)
    }
    accepted.push(event)
  }
  return lines
}
