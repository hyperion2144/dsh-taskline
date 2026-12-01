/**
 * Owner-only RPC channel the UI uses to change tasks and read pressure.
 *
 * Same rules as the model-facing tools: every write is a planned patch.
 */
import { foldTaskEvents, planPatches } from '../model/index.js'
import { appendEvent, readEvents } from '../records.js'
import { boundariesFor } from './tools.js'
import { taskSummary } from './summary.js'

export const TASKLINE_CHANNEL = '/taskline'

/**
 * @param deps.scope connection scope with `sessions`
 * @param deps.settingsOf() resolved settings
 * @param deps.pressureOf(session) Promise<pressure | null>
 */
export function handleTasklineRpc(deps) {
  const forbidden = { ok: false, error: { code: 'taskline/forbidden', message: 'taskline requests require owner access', details: {} } }
  return async (method, payload, signal, peer) => {
    if (peer?.principal?.kind !== 'owner') return forbidden
    try {
      signal?.throwIfAborted()
      // The UI language for host texts needs no session.
      if (method === 'locale') {
        deps.publishLocale?.(payload?.active)
        return { ok: true, value: null }
      }
      const session = deps.scope.sessions.get(String(payload?.sessionId ?? ''))
      if (session === undefined) {
        return { ok: false, error: { code: 'taskline/unknown-session', message: `unknown session ${String(payload?.sessionId ?? '')}`, details: {} } }
      }
      const tree = () => foldTaskEvents(readEvents(session))
      // A forked session is marked the first time anything reads it, so the panel
      // shows the inherited chip before its first turn.
      deps.markFork?.(session)
      switch (method) {
        case 'read':
          return { ok: true, value: { tasks: taskSummary(tree()).tasks, openRootId: tree().openRootId, pressure: await deps.pressureOf(session) } }
        case 'patch': {
          const events = planPatches(tree(), payload?.patches ?? [], {
            atSeq: session.seq,
            maxDepth: deps.settingsOf().nesting.maxDepth,
            ...boundariesFor(session, tree()),
          })
          // Stamped so the next state injection can tell the model what the user changed.
          for (const event of events) appendEvent(session, { ...event, source: 'sidebar' })
          // Sidebar changes reach the model at once: next step while it runs, or an
          // automatic turn while it is idle (deps.announce; errors degrade to the
          // next regular injection, which lists the changes anyway).
          if (events.length > 0) { try { deps.announce?.(session) } catch { /* degraded */ } }
          return { ok: true, value: { applied: events.length, openRootId: tree().openRootId, tasks: taskSummary(tree()).tasks } }
        }
        default:
          return { ok: false, error: { code: 'taskline/unknown-method', message: `unknown method ${String(method)}`, details: {} } }
      }
    } catch (error) {
      return { ok: false, error: { code: 'taskline/request-failed', message: String(error?.message ?? error), details: {} } }
    }
  }
}
