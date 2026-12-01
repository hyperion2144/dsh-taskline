/**
 * Host half of dsh-taskline-engine (the always-on gate entry).
 *
 * Order matters: the rename hook and the latch are registered synchronously so
 * they exist before any agent preset resolves its config. The fold tools come
 * after; they only need the core service once a session is running.
 */
import { onLocaleChange } from 'dsh-taskline-core/i18n'
import { createFoldTools } from './tools.js'
import { ENGINE_PACKAGE, installLatch, installRenameHook } from './hook.js'

export const name = 'taskline-engine-host'
export const inject = ['tools']

export function apply(ctx) {
  installRenameHook(ctx, ENGINE_PACKAGE)
  installLatch(ctx)

  let tokenMeter
  ctx.inject(['tokenMeter'], (scope) => {
    tokenMeter = scope.tokenMeter
  })

  // Tool descriptions are strings fixed at registration: re-register on language change.
  const foldTools = () => createFoldTools({
    taskline: () => ctx.get('taskline'),
    meter: () => tokenMeter,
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
    disposeFoldTools = foldTools().map((tool) => ctx.tools.register(tool))
  }
  registerFoldTools()
  ctx.effect(() => onLocaleChange(() => { registerFoldTools() }), 'taskline: localized fold tools')
}
