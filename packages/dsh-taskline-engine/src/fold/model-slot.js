/**
 * The auxiliary-model slot for engine-written summaries: `taskline-fold`.
 *
 * DSH 0.4 lets each auxiliary task pick its model (the conversation's own, the
 * shared auxiliary model, or a pinned pair) and reasoning effort, on the
 * declaring bundle's plugin page. Every summary the engine writes — the hard
 * line's automatic folds, the units a `compress` call left to the engine, a
 * re-fold — goes through this one task, so one choice covers them all.
 *
 * The task defaults to the primary model on purpose. A summary request replays
 * the conversation's leading prefix so the provider serves it from its cache
 * (ADR 0014); a different model has never seen that prefix and is billed for
 * all of it. The summarizer therefore sends the span alone to any other route
 * (fold/summarizer.js `summarizationTarget`).
 *
 * Before DSH 0.4 the auxiliary-model package does not exist: the import fails,
 * no slot is published, and the summarizer keeps using the conversation's route.
 */
import { FOLD_SLOT } from './summarizer.js'

const AUXILIARY_PACKAGE = '@deepseek-ai/dsh-auxiliary-model'

/** The one task id; its preference row is `auxiliary-model-taskline-fold`. */
export const FOLD_TASK = 'taskline-fold'

const LABEL = Object.freeze({
  en: 'Taskline folding summaries',
  zh: '任务线折叠摘要',
})

/**
 * Declare the fold task and publish its slot for the summarizer.
 *
 * The published value is a latch, not the slot: the auxiliary-model package is
 * imported asynchronously, and a fold that starts before the import finishes must
 * wait for it instead of silently reading "no slot" and skipping the user's
 * choice. The latch settles to undefined before DSH 0.4.
 *
 * @param ctx the declaring plugin's context: `bindSlot` files the task under this
 *        row's id, so the choice appears on this bundle's plugin page
 * @returns the disposer that withdraws the latch
 */
export function installFoldSlot(ctx) {
  const previous = globalThis[FOLD_SLOT]
  const latch = { ready: bind(ctx) }
  globalThis[FOLD_SLOT] = latch
  return () => {
    if (globalThis[FOLD_SLOT] === latch) globalThis[FOLD_SLOT] = previous
  }
}

async function bind(ctx) {
  let module
  try {
    module = await import(AUXILIARY_PACKAGE)
  } catch {
    // DSH before 0.4: nothing to bind, the summarizer keeps the conversation's route.
    return undefined
  }
  const { AuxiliaryModel } = module
  if (typeof AuxiliaryModel?.bindSlot !== 'function') return undefined
  return AuxiliaryModel.bindSlot(ctx, {
    id: FOLD_TASK,
    label: LABEL,
    defaultModel: 'primary',
    defaultEffort: 'inherit',
    // The replayed prefix carries the conversation's history to whatever
    // provider the user picks: the settings page says so beside the choice.
    notice: 'history',
  })
}
