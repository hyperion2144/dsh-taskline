/** Shared formatting and measurement for the taskline client. */
import { createElement as h } from 'react'
import { Tag } from '@deepseek-ai/dsh-client-ui-primitives'

import { dictionaries } from './locales.js'

export function formatTokens(value) {
  if (!Number.isFinite(value) || value <= 0) return '0'
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}m`
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`
  return String(Math.round(value))
}

/** Semantic Tag tones per status, as the timeline plugin does. */
export const STATUS_TONE = Object.freeze({
  pending: 'neutral',
  active: 'info',
  paused: 'neutral',
  blocked: 'warning',
  done: 'success',
  retired: 'quiet',
})

// Labels tolerate a missing `t` (a call site that forgets it must not crash the
// panel): fall back to the English dictionary, then to the key itself.
const FALLBACK = dictionaries.en
function label(t, key) {
  const text = typeof t === 'function' ? t(key) : undefined
  return typeof text === 'string' && text !== '' ? text : FALLBACK[key] ?? key
}

export function statusLabel(status, t) {
  return label(t, `status.${status}`)
}

export function kindLabel(kind, t) {
  return label(t, `kind.${kind}`)
}
export function isOpen(status) {
  return status === 'pending' || status === 'active' || status === 'paused' || status === 'blocked'
}

/** Status tag for a task row. */
export function StatusTag({ status, t }) {
  return h(Tag, { tone: STATUS_TONE[status] ?? 'neutral' }, statusLabel(status, t))
}

/** Fold totals for one task from its fold records. */
export function foldTotals(folds) {
  let tokens = 0
  let after = 0
  for (const fold of folds) {
    tokens += fold.tokens ?? 0
    after += fold.afterTokens ?? 0
  }
  return { tokens, after, count: folds.length }
}

/** Percent text, keeping incomplete work below 100. */
export function formatProgress(value) {
  const percent = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * 100
  return Math.round(Math.min(percent, value < 1 ? 99 : 100))
}

/**
 * Leaf-count progress for every task and for the whole tree: the share of
 * leaves under a task by status. Explicit `done` segments on a leaf win.
 */
export function measureTasks(tasks) {
  const children = new Map()
  for (const task of tasks) {
    if (task.parentTaskId === null) continue
    const list = children.get(task.parentTaskId) ?? []
    list.push(task.id)
    children.set(task.parentTaskId, list)
  }
  const parts = new Map()
  const leavesOf = (id) => {
    const own = children.get(id) ?? []
    return own.length === 0 ? [id] : own.flatMap(leavesOf)
  }
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const measure = (ids) => {
    const counts = { done: 0, active: 0, pending: 0, blocked: 0 }
    let progress = 0
    for (const id of ids) {
      const task = byId.get(id)
      if (task === undefined) continue
      const status = task.status === 'retired' ? 'done' : task.status
      counts[status] = (counts[status] ?? 0) + 1
      if (Array.isArray(task.done) && task.done[1] > 0) progress += Math.min(1, task.done[0] / task.done[1])
      else if (status === 'done') progress += 1
    }
    const total = Math.max(1, ids.length)
    const fraction = (count) => count / total
    const status = counts.blocked > 0 ? 'blocked' : counts.active > 0 ? 'active' : counts.done === ids.length && ids.length > 0 ? 'done' : 'pending'
    return {
      progress: progress / total,
      status,
      leaves: ids.length,
      parts: {
        done: { fraction: fraction(counts.done) },
        active: { fraction: fraction(counts.active) },
        pending: { fraction: fraction(counts.pending) },
        blocked: { fraction: fraction(counts.blocked) },
      },
    }
  }
  for (const task of tasks) parts.set(task.id, measure(leavesOf(task.id)))
  parts.set(null, measure(tasks.filter((task) => task.parentTaskId === null).flatMap((task) => leavesOf(task.id))))
  return parts
}

/** A thrown value as one readable line; never '[object Object]'. */
export function describeError(error) {
  if (error === undefined || error === null) return String(error)
  if (typeof error === 'string') return error
  const message = error.message ?? error.code
  if (typeof message === 'string' && message !== '') return message
  try {
    return JSON.stringify(error)
  } catch {
    return String(error)
  }
}
