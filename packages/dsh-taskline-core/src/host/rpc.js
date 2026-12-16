/**
 * Owner-only RPC channel the UI uses to change tasks and read pressure.
 *
 * Same rules as the model-facing tools: every write is a planned patch.
 */
import { foldTaskEvents, planPatches } from '../model/index.js'
import { planControl } from './control.js'
import { appendEvent, readEvents, surfaceFor, buildTree } from '../records.js'
import { boundariesFor } from './tools.js'
import { taskSummary } from './summary.js'

export const TASKLINE_CHANNEL = '/taskline'

/**
 * @param deps.scope connection scope with `sessions`
 * @param deps.settingsOf() resolved settings
 * @param deps.pressureOf(session) Promise<pressure | null>
 * @param deps.deliver(session, text) boolean — hand a control request to the model
 *   (steering while it runs, a turn while it is idle); false when that failed
 * @param deps.read(session) the taskline events (tests inject an in-memory log)
 * @param deps.append(session, event) record one event (tests inject an in-memory log)
 */
export function handleTasklineRpc(deps) {
  const forbidden = { ok: false, error: { code: 'taskline/forbidden', message: 'taskline requests require owner access', details: {} } }
  const read = deps.read ?? readEvents
  const append = deps.append ?? appendEvent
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
      const tree = () => foldTaskEvents(read(session), { surface: surfaceFor(session) })
      // A forked session is marked the first time anything reads it, so the panel
      // shows the inherited chip before its first turn.
      deps.markFork?.(session)
      switch (method) {
        case 'read': {
        // buildTree (not the bare foldTaskEvents) so the engine's own records —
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
        return { ok: true, value: { tasks: taskSummary(full).tasks, openRootId: full.openRootId, pressure: await deps.pressureOf(session), timeline: deps.timelinePresent?.() !== false, folds } }
      }
        case 'patch': {
          const events = planPatches(tree(), payload?.patches ?? [], {
            atSeq: session.seq,
            maxDepth: deps.settingsOf().nesting.maxDepth,
            ...boundariesFor(session, tree()),
          })
          // Stamped so the next state injection can tell the model what the user changed.
          for (const event of events) append(session, { ...event, source: 'sidebar' })
          // Sidebar changes reach the model at once: next step while it runs, or an
          // automatic turn while it is idle (deps.announce; errors degrade to the
          // next regular injection, which lists the changes anyway).
          if (events.length > 0) { try { deps.announce?.(session) } catch { /* degraded */ } }
          return { ok: true, value: { applied: events.length, openRootId: tree().openRootId, tasks: taskSummary(tree()).tasks } }
        }
        case 'request': {
          // A pause or a continue is a request the model applies at its next safe
          // checkpoint (ADR 0011), never a status the sidebar writes by itself.
          const planned = planControl(tree(), payload)
          if (!planned.ok) return planned
          // `waiting` is null when the request is new (review #73).
          if (planned.value.waiting !== null && planned.value.waiting !== undefined) {
            return { ok: true, value: { request: planned.value.waiting, dispatch: false, tasks: taskSummary(tree()).tasks } }
          }
          const event = { ...planned.value.event, atSeq: session.seq }
          append(session, event)
          let delivery = 'unknown'
          try {
            if (deps.deliver?.(session, planned.value.message) === true) delivery = 'accepted'
          } catch {
            // The request stays recorded; the next state injection lists it as waiting.
          }
          append(session, { op: 'request-delivery', requestAt: event.atSeq, delivery, source: 'sidebar' })
          const request = tree().requests.find((entry) => entry.atSeq === event.atSeq) ?? { ...event, delivery, outcome: 'pending' }
          return { ok: true, value: { request, dispatch: delivery === 'accepted', tasks: taskSummary(tree()).tasks } }
        }
        default:
          return { ok: false, error: { code: 'taskline/unknown-method', message: `unknown method ${String(method)}`, details: {} } }
      }
    } catch (error) {
      return { ok: false, error: { code: 'taskline/request-failed', message: String(error?.message ?? error), details: {} } }
    }
  }
}
