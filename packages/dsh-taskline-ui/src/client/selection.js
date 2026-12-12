/**
 * Cross-slot selection: a tool card asks the panel to focus one task. The card
 * knows the session and the task; the panel owns the selection state. Requests
 * made before the panel mounts wait in the map and are taken on mount.
 */
const pending = new Map()
const listeners = new Map()

/** Ask the panel of `sessionId` to open the task `taskId` (or just the tree). */
export function requestSelection(sessionId, taskId) {
  if (taskId === undefined || taskId === null) return
  const list = listeners.get(sessionId)
  if (list !== undefined && list.length > 0) {
    for (const listener of list) listener(taskId)
    return
  }
  pending.set(sessionId, taskId)
}

/** Run `listener` with each selection for `sessionId`; returns the unsubscribe. */
export function subscribeSelection(sessionId, listener) {
  const list = listeners.get(sessionId) ?? []
  list.push(listener)
  listeners.set(sessionId, list)
  return () => {
    const current = listeners.get(sessionId) ?? []
    listeners.set(sessionId, current.filter((entry) => entry !== listener))
  }
}

/** A selection that arrived before the panel mounted, if any. */
export function takeSelection(sessionId) {
  const taskId = pending.get(sessionId)
  if (taskId === undefined) return undefined
  pending.delete(sessionId)
  return taskId
}
