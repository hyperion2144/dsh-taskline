/**
 * Owner-only RPC channel the enhanced Timeline panel reads taskline's fold
 * records through (per-task fold badges and summaries for the Timeline UI).
 */
import { buildTree } from '../records.js'
import { taskSummary } from './summary.js'

export const TASKLINE_CHANNEL = '/taskline'

/**
 * @param deps.scope connection scope with `sessions`
 */
export function handleTasklineRpc(deps) {
  const forbidden = { ok: false, error: { code: 'taskline/forbidden', message: 'taskline requests require owner access', details: {} } }
  return async (method, payload, signal, peer) => {
    if (peer?.principal?.kind !== 'owner') return forbidden
    try {
      signal?.throwIfAborted()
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
          const full = buildTree(session)
          // Flat per-unit rows drive the tree badges and task details; records
          // keep the whole fold (units, sizes, span, loose, tier) for the
          // folds page, which groups by task like the 0.2.0 panel did.
          // The folds page contracts newest-first (0.2.0 reversed its lists in
          // the projection view); buildTree hands them back in log order.
          const records = (full.folds ?? []).slice(-200).reverse()
          const folds = records.flatMap((fold) => {
            const units = Array.isArray(fold.units) && fold.units.length > 0 ? fold.units : [fold]
            return units.map((unit) => ({
              unitId: unit.id ?? unit.unitId ?? fold.unitId ?? '',
              taskId: unit.taskId ?? fold.taskId ?? null,
              title: unit.title ?? fold.title ?? '',
              kind: unit.kind ?? fold.kind ?? 'task',
              tokens: unit.tokens ?? fold.tokens ?? 0,
              afterTokens: unit.afterTokens ?? fold.afterTokens ?? null,
              by: unit.by ?? fold.by ?? 'model',
              summary: typeof unit.summary === 'string' ? unit.summary : (typeof fold.summary === 'string' ? fold.summary : ''),
            }))
          })
          const tasks = [...(full.tasks?.values?.() ?? [])].map((task) => ({
            id: task.id,
            timelineId: task.timelineId ?? null,
            title: task.title,
            status: task.status,
            foldState: task.foldState ?? 'none',
          }))
          return {
            ok: true,
            value: {
              tasks: tasks.length > 0 ? tasks : taskSummary(full).tasks,
              folds,
              records,
              recalls: (full.recalls ?? []).slice(-200).reverse(),
              prunes: (full.prunes ?? []).slice(-200).reverse(),
            },
          }
        }
        default:
          return { ok: false, error: { code: 'taskline/unknown-method', message: `unknown method ${String(method)}`, details: {} } }
      }
    } catch (error) {
      return { ok: false, error: { code: 'taskline/request-failed', message: String(error?.message ?? error), details: {} } }
    }
  }
}
