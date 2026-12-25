/**
 * Host half of dsh-taskline-engine (the always-on gate entry).
 *
 * Order matters: the rename hook and the latch are registered synchronously so
 * they exist before any agent preset resolves its config. The fold tools come
 * after; they only need the core service once a session is running.
 */
import { onLocaleChange } from 'dsh-taskline-core/i18n'
import { createFoldTools } from './tools.js'
import { releaseProjection } from './release.js'
import { registerReleaseProjection } from './projection.js'
import { ENGINE_PACKAGE, installLatch, installRenameHook } from './hook.js'
import { calibratedMeter } from 'dsh-taskline-core/units'

export const name = 'taskline-engine-host'
export const inject = ['tools']

export function apply(ctx) {
  installRenameHook(ctx, ENGINE_PACKAGE)
  installLatch(ctx)

  let tokenMeter
  ctx.inject(['tokenMeter'], (scope) => {
    // Calibrated from here on (core units/pricing.js): a fold the model wrote
    // sizes its units with the same prices as the foldable list that named them.
    // The raw meter left a model-written record a fifth larger than its unit
    // (r53: 27,344 against 22,375 for the same two files).
    tokenMeter = calibratedMeter(scope.tokenMeter)
  })

  // The release projection (host/release.js), registered before any session is
  // opened, so a log that carries release records is read with it. A session
  // opened without this plugin simply shows the original summaries again.
  // The task tools' shrink pass (review #104): a task over the ceiling stores its
  // largest results the way CCR does before a close or a split is refused. The
  // core half reads it off a global symbol, like the summarizer.
  ctx.inject(['compaction'], (scope) => {
    const engine = scope.compaction
    if (engine === null || typeof engine?.shrinkUnitFor !== 'function') return
    globalThis[Symbol.for('dsh-taskline.shrinkUnit')] = (session, taskId, limit) => engine.shrinkUnitFor(session, taskId, limit)
  })

  ctx.inject(['sessions'], () => {
    // Root-fiber registration: the definition must outlive this plugin's
    // reload/upgrade, because live sessions remember the exact object they
    // used (host/projection.js).
    registerReleaseProjection(ctx, releaseProjection)
  })

  // Tool descriptions are strings fixed at registration: re-register on language change.
  const foldTools = () => createFoldTools({
    ctx: () => ctx,
    taskline: () => ctx.get('taskline'),
    meter: () => tokenMeter,
    // A batch the model wrote only in part needs an engine summary for the rest;
    // the engine publishes its summarizer on a global symbol (see engine.js).
    summarize: (input, agent, signal, labels) => {
      const summarize = globalThis[Symbol.for('dsh-taskline.summarizer')]
      if (typeof summarize !== 'function') throw new Error('taskline compress: no engine summarizer is available for the units you did not summarize')
      return summarize(input, agent, signal, labels)
    },
    recover: (error, agent, sourceEventSeqs, signal) => ctx.waterfall('compaction/summary-error', {
      session: agent.session,
      sourceEventSeqs,
      error,
      ...signal === undefined ? {} : { signal },
    }, () => false),
  })
  let disposeFoldTools = []
  const registerFoldTools = () => {
    for (const dispose of disposeFoldTools) { try { dispose() } catch { /* already gone */ } }
    disposeFoldTools = foldTools().map((tool) => {
      // Register one by one: a single bad definition used to abort the whole batch,
      // which showed up as "unknown tool" for every fold tool but no error anywhere.
      try {
        return ctx.tools.register(tool)
      } catch (error) {
        console.warn(`[taskline] tool ${tool?.name ?? '?'} not registered:`, error instanceof Error ? error.message : String(error))
        return () => {}
      }
    })
  }
  registerFoldTools()
  ctx.effect(() => onLocaleChange(() => { registerFoldTools() }), 'taskline: localized fold tools')
}
