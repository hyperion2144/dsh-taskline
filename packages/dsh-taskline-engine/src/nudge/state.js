/**
 * Nudge state and text. A nudge is a durable event; whether it is still
 * outstanding is derived from what happened after it.
 */

import { estimateTokens } from 'dsh-taskline-core/recall'
import { targetText } from 'dsh-taskline-core/summary'
import { fill, texts } from 'dsh-taskline-core/i18n'

/** State of the latest nudge: active until a fold lands after it. */
export function nudgeState(tree, session) {
  const last = tree.nudges.length === 0 ? null : tree.nudges[tree.nudges.length - 1]
  if (last === null) return { active: false, handled: false, turnsSince: Infinity, atSeq: null }
  const handled = tree.folds.some((fold) => fold.atSeq > last.atSeq)
  let turnsSince = 0
  for (const event of session.snapshotEvents?.() ?? []) {
    if (event?.type === 'turn/end' && event.seq > last.atSeq) turnsSince += 1
  }
  return { active: !handled, handled, turnsSince, atSeq: last.atSeq }
}

function formatTokens(tokens) {
  if (tokens >= 1000) return `${(tokens / 1000).toFixed(tokens >= 10000 ? 0 : 1)}k`
  return String(tokens)
}

/** The reminder the model sees: pressure, the foldable units, and how to fold them. */
export function nudgeText(plan, pressure, settings) {
  const units = [...plan.units, ...plan.refoldGroups]
  const percent = pressure.ratio === null ? '?' : `${Math.round(pressure.ratio * 100)}`
  const window = pressure.contextWindow === null ? '?' : formatTokens(pressure.contextWindow)
  const t = texts()
  const lines = [
    fill(t.nudge.header, { percent, used: formatTokens(pressure.totalTokens), window, soft: Math.round(settings.pressure.softRatio * 100) }),
    t.nudge.units,
    ...units.map((unit) => `- ${fill(t.nudge.unit, { id: unit.id, title: unit.title, tokens: formatTokens(unit.tokens), from: unit.fromSeq, to: unit.toSeq, target: targetText(unit.tokens) })}`),
    fill(t.nudge.suggest, { spec: t.summarySpec.short }),
    ...(settings.pressure.autoFold
      ? [fill(t.nudge.autoFoldOn, { turns: settings.pressure.nudgeWaitTurns })]
      : [t.nudge.autoFoldOff]),
  ]
  return lines.join('\n')
}

/** Append the nudge as its own context row and record it. */
export function appendNudge(session, text, pressure) {
  session.append('user/message', {
    id: crypto.randomUUID(),
    role: 'user',
    content: [{ type: 'text', text: `<system-reminder>\n${text}\n</system-reminder>` }],
    // `summary` is what DSH's context row shows without expanding (its `notice` form).
    source: { kind: 'taskline', form: 'notice', summary: text.split('\n')[0], sections: [{ name: 'taskline-nudge', text }] },
  }, { surfaceOp: 'append' })
  return { pressure: pressure.ratio ?? 0, atSeq: session.seq }
}

export { estimateTokens }
