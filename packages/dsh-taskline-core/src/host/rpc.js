/**
 * Owner-only RPC channel the enhanced Timeline panel reads taskline's fold
 * records through (per-task badges and summaries) and syncs the UI language.
 */
import { buildTree } from '../records.js'
import { taskSummary } from './summary.js'

export const TASKLINE_CHANNEL = '/taskline'

/**
 * @param deps.scope connection scope with `sessions`
 * @param deps.read(session) the taskline events (tests inject an in-memory log)
 */
export function handleTasklineRpc(deps) {
  const forbidden = { ok: false, error: { code: 'taskline/forbidden', message: 'taskline requests require owner access', details: {} } }
  const read = deps.read ?? readEvents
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
      switch (method) {
        case 'read': {
          // buildTree (not a bare event fold) so the engine's own records —
          // folds, recalls, CCR stores — ride along: the enhanced Timeline panel
          // renders the per-task fold badges and summaries from them.
          const full = buildTree(session)
          const folds = full.folds
            .flatMap((fold) => (Array.isArray(fold.units) ? fold.units : []))
            .slice(-200)
            .map((unit) => ({
              unitId: unit.id,
              taskId: unit.taskId ?? null,
              title: unit.title ?? '',
              kind: unit.kind ?? 'task',
              tokens: unit.tokens ?? 0,
              by: unit.by ?? 'model',
              summary: typeof unit.summary === 'string' ? unit.summary : '',
            }))
          return { ok: true, value: { tasks: taskSummary(full).tasks, folds } }
        }
        default:
          return { ok: false, error: { code: 'taskline/unknown-method', message: `unknown method ${String(method)}`, details: {} } }
      }
    } catch (error) {
      return { ok: false, error: { code: 'taskline/request-failed', message: String(error?.message ?? error), details: {} } }
    }
  }
}
