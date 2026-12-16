// The hard-line ladder (task-driven compaction §4.5): past the hard line, or
// recovering from an overflow, fold whatever it takes — one step at a time,
// each step the fallback for the one before. The engine wires the dependencies
// (its plan, retain levels, fold driver, prune and store passes); this module
// owns the order and the bookkeeping.
import { ENGINE_MIN_FOLD_TOKENS } from 'dsh-taskline-core/units'
import { eventAt } from 'dsh-taskline-core/attribution'
import { isTruncatedCheckpoint } from '../fold/truncate.js'
import { engineFoldable } from './unfoldable.js'
import { logError } from '../support/log.js'

export async function forcedFold(agent, {
  trigger,
  signal,
  goal,
  measure,
  contextWindow,
  planOf,
  retainOf,
  foldUnits,
  pruneAll,
  storeOpen,
  unfoldable,
  logger,
}) {
  const session = agent.session
  const overflow = trigger === 'context-overflow'
  const all = () => {
    const plan = planOf()
    return [...plan.units, ...plan.refoldGroups]
  }
  const engineOnly = () => engineFoldable(all(), ENGINE_MIN_FOLD_TOKENS, unfoldable)
  // A forced fold offers what the plan does not, large enough to pay for the
  // replacement. A checkpoint a truncated section wrote is never folded again
  // on its own: cutting a cut text again saves a few tokens and re-bills the
  // whole tail. The retain levels leave out the spans a summary could not
  // make smaller; under normal protection those are offered and cut at once.
  // At the hard line a lone truncated checkpoint is still left alone (cutting
  // a cut text saves little and re-bills the tail). On an OVERFLOW nothing is
  // left out: the request was already refused, so there is no tail to save
  // and every token counts (A9 — such a checkpoint used to be skipped for good).
  const cuttable = (units) => units.filter((unit) => overflow || unit.fromSeq !== unit.toSeq || !isTruncatedCheckpoint(eventAt(session, unit.fromSeq)))
  const forcedUnits = (units) => engineFoldable(cuttable(units), ENGINE_MIN_FOLD_TOKENS, unfoldable)
  const cutAtOnce = () => engineFoldable(cuttable(all()), ENGINE_MIN_FOLD_TOKENS, new Set())
  // `truncateOnly` names units: the remembered keys are `id@from..to`.
  const truncateOnly = new Set([...unfoldable].map((key) => key.slice(0, key.indexOf('@'))))
  const normal = (force, pick = () => true) => foldUnits({
    trigger,
    signal,
    measure,
    // The forced fold aims for the goal: the hard line, or on an overflow the trimmed size.
    targetTokens: goal,
    minOne: overflow,
    candidates: force ? cutAtOnce().filter(pick) : engineOnly().filter(pick),
    replan: force ? () => cutAtOnce().filter(pick) : () => engineOnly().filter(pick),
    offered: () => planOf().units,
    force,
    // A span already found not smaller is not written again: it is truncated at once.
    truncateOnly: force ? truncateOnly : undefined,
    unfoldable,
  })
  const forced = (level) => {
    const span = () => retainOf(level, Math.max(0, measure() - goal))
    const units = () => {
      const retain = span()
      return retain === null ? [] : forcedUnits(retain.units)
    }
    return foldUnits({
      trigger,
      signal,
      measure,
      targetTokens: goal,
      minOne: true,
      candidates: units(),
      replan: units,
      offered: units,
      force: true,
      reach: false,
      planOf: span,
      unfoldable,
    })
  }
  // The hard-line order (task-driven compaction §4.5): less lossy first — the
  // closed tasks and gaps fold whole, then the open tasks' large results are
  // stored (placeholders, recoverable), then each open task's head folds as
  // one unit (summary written by the engine over the placeholders), and only
  // then truncation and the retain window fold text away.
  const steps = [
    ['fold closed tasks and gaps', () => normal(false, (unit) => unit.head !== true)],
    ['prune every large tool result', () => {
      const pruned = pruneAll()
      return { folded: pruned.map((entry) => ({ unit: { id: `pruned-${entry.seq}` }, batch: [], outcome: {} })), failed: [], last: null }
    }],
    ['store the open tasks\' large tool results', () => {
      const stored = storeOpen()
      if (stored.length > 0) logger?.info?.(`taskline stored ${stored.length} open-task result(s) past the hard line`)
      return { folded: [], failed: [], last: null }
    }],
    ['fold the open tasks\' heads', () => normal(false, (unit) => unit.head === true)],
    ['truncate what no summary made smaller', () => normal(true)],
    ['fold down to the retain window', () => forced('share')],
    ['fold all but the last nodes', () => forced('recent')],
  ]
  let landed = 0
  let last = null
  for (const [step, run] of steps) {
    if (measure() < goal) break
    try {
      const outcome = await run()
      landed += outcome.folded.length
      if (outcome.last !== null) last = outcome.last
    } catch (error) {
      if (signal?.aborted === true) throw error
      logger?.warn?.(`taskline forced fold, step "${step}" failed: ${logError(error)}`)
    }
  }
  if (overflow && landed === 0 && all().length > 0) {
    throw new Error('compaction: no unit could be folded to recover from the context overflow')
  }
  if (measure() >= goal) {
    logger?.warn?.(`taskline: the context is still above the ${overflow ? 'overflow goal' : 'hard line'} after the forced fold (${measure()} tokens, goal ${goal})`)
  }
  return last
}

