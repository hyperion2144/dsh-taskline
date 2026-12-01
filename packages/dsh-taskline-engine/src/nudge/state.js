/**
 * Nudge state and text. A nudge is a durable event; whether it is still
 * outstanding is derived from what happened after it.
 */

import { promptTokensOf } from 'dsh-taskline-core/units'
import { fill, texts } from 'dsh-taskline-core/i18n'

/** A tier-1 nudge whose fold took less than this share of the offered mass marks the channel as not draining (bili STALL_HARVEST_RATIO). */
const STALL_HARVEST_RATIO = 0.5

/**
 * State of the latest nudge: active until a fold lands after it. `levelAfter` is
 * the lowest level the context has stood at since the nudge — the level growth
 * is measured from. billion-context keeps its nudge references as low-water
 * marks that only ride down with the observed token count. 0 when no nudge was
 * shown yet.
 * @param tree the folded tree
 * @param session the session
 * @param totalTokens the context's size right now, when it is known
 */
export function nudgeState(tree, session, totalTokens = undefined) {
  const last = tree.nudges.length === 0 ? null : tree.nudges[tree.nudges.length - 1]
  if (last === null) return { active: false, handled: false, atSeq: null, levelAfter: 0 }
  const afterNudge = tree.folds.filter((fold) => fold.atSeq > last.atSeq)
  const handled = afterNudge.length > 0
  // A record from before the total was kept has no level: growth then counts
  // from the session's start.
  let level = Number.isFinite(last.totalTokens) ? last.totalTokens : 0
  const measured = level > 0
  const events = session.snapshotEvents?.() ?? []
  for (const event of events) {
    if (event?.seq <= last.atSeq) continue
    if (measured && event?.type === 'assistant/message') {
      const prompt = promptTokensOf(event.data?.usage)
      if (prompt !== null) level = Math.min(level, prompt)
    }
  }
  if (measured && Number.isFinite(totalTokens)) level = Math.min(level, totalTokens)
  return { active: !handled, handled, atSeq: last.atSeq, levelAfter: Math.max(0, level) }
}

/**
 * Tier-1's channel proven not to drain: the last tier-1 nudge was answered by
 * folds taking less than half the mass it offered, and no distillation has
 * landed since (bili's t1HarvestStall, STALL_HARVEST_RATIO 0.5). While set, a
 * qualified distillation tier may fire ahead of tier 1.
 * @param tree the folded tree
 */
export function t1StallOf(tree) {
  const fire = [...tree.nudges].reverse().find((nudge) => nudge.tier === 1 && Number.isFinite(nudge.pendingT1) && nudge.pendingT1 > 0)
  if (fire === undefined) return false
  const after = tree.folds.filter((fold) => fold.atSeq > fire.atSeq)
  if (after.length === 0) return false
  // A distillation proves the distill channel delivers: the stall clears.
  if (after.some((fold) => fold.kind === 'summary-group')) return false
  const answered = after.reduce((sum, fold) => sum + (fold.tokens ?? 0), 0)
  return answered < STALL_HARVEST_RATIO * fire.pendingT1
}

function formatTokens(tokens) {
  if (tokens >= 1000) return `${(tokens / 1000).toFixed(tokens >= 10000 ? 0 : 1)}k`
  return String(tokens)
}

/** A unit line; a task that surfaces as several segments says which one this is (review #100). */
const describeUnit = (unit) => `- ${fill(texts().nudge.unit, { id: unit.id, title: unit.title ?? '', tokens: formatTokens(unit.tokens), from: unit.fromSeq, to: unit.toSeq })}${unit.segment === undefined ? '' : ` ${fill(texts().nudge.unitSegment, { index: unit.segment.index, count: unit.segment.count, reason: texts().nudge.segmentReason[unit.splitBy] ?? '' })}`}`

/**
 * The reminder the model sees, structured like billion-context's nudge (ADR 0015):
 * an efficiency note (never a percentage), the compression doctrine, the summary
 * spec or the tier's distillation rules, and the foldable units oldest first.
 * What and how much to fold is the model's call.
 * @param plan the unit plan
 * @param lines the engine's lines (units/protect.js `pressureLines`)
 * @param decision the decideNudge outcome ({ tier, emergency, escalation })
 * @param breakdown { system, tool, summaries, text, growth } context composition in tokens
 */
export function nudgeText(plan, lines, decision, breakdown = {}) {
  const t = texts()
  const tier = decision?.tier ?? 1
  const emergency = decision?.emergency === true
  const parts = []
  parts.push(emergency ? t.nudge.emergencyHeader : t.nudge.header)
  parts.push('', t.nudge.philosophy)
  const composition = [`system ${formatTokens(breakdown.system ?? 0)}`, `tool ${formatTokens(breakdown.tool ?? 0)}`, `summaries ${formatTokens(breakdown.summaries ?? 0)}`, `text ${formatTokens(breakdown.text ?? 0)}`].join(' | ')
  parts.push('', `${t.nudge.breakdown}: ${composition}${breakdown.growth > 0 ? ` (+${formatTokens(breakdown.growth)})` : ''}`)
  if (tier >= 2) {
    parts.push('', fill(t.nudge.tierTrigger, { tier, name: tier === 2 ? t.nudge.distillName : t.nudge.condenseName }))
    parts.push(tier === 2 ? t.summarySpec.distill : t.summarySpec.condense)
    // The targets are the distill groups over that tier's summaries.
    const targets = (plan.refoldGroups ?? []).filter((group) => (group.tiers ?? [1]).every((value) => value < tier) && (group.tiers ?? [1]).length > 0)
    parts.push('', fill(t.nudge.targets, { count: targets.length }))
    for (const group of targets.slice(0, 12)) parts.push(describeUnit(group))
    parts.push('', fill(t.nudge.tierExample, { id: targets[0]?.id ?? 'fold-1' }))
  } else {
    parts.push('', t.summarySpec.short)
    const units = [...plan.units].sort((left, right) => left.fromPos - right.fromPos)
    parts.push('', t.nudge.units)
    for (const unit of units.slice(0, 20)) parts.push(describeUnit(unit))
    const rest = units.slice(20)
    if (rest.length > 0) parts.push(fill(t.nudge.rest, { count: rest.length, tokens: formatTokens(rest.reduce((total, unit) => total + (unit.tokens ?? 0), 0)) }))
  }
  const oversizedBlock = oversizedText(plan, lines)
  if (oversizedBlock !== null) parts.push('', oversizedBlock)
  parts.push('', t.nudge.oneCall)
  return parts.join('\n')
}

/** Append the nudge as its own context row and return the record's fields. */
/**
 * The over-ceiling block on its own: a unit is never cut (ADR 0021), so a task
 * over the ceiling can be neither folded nor closed until the model splits it.
 * Sent on any step that finds one — not only when the growth gate opens.
 * @returns the block, or null when nothing is over the ceiling
 */
export function oversizedText(plan, lines) {
  // A unit whose whole span is one message cannot be divided: it stays out of the
  // notice entirely (the model has nothing to name) and out of the de-dupe key,
  // so it is never advertised again (review #107).
  const oversized = (Array.isArray(plan?.oversized) ? plan.oversized : []).filter((entry) => entry.splittable !== false)
  if (oversized.length === 0) return null
  const t = texts()
  const block = [fill(t.nudge.oversizedHeading, { count: oversized.length, max: formatTokens(lines?.maxUnitChars ?? 40000) })]
  for (const entry of oversized.slice(0, 8)) {
    const id = entry.taskId ?? (entry.fromSeq === undefined ? '' : `gap-${entry.fromSeq}`)
    block.push('- ' + fill(t.nudge.oversizedUnit, { id, title: entry.title ?? '', chars: formatTokens(entry.chars) }))
  }
  block.push(t.nudge.oversizedHint)
  return block.join('\n')
}
/** Append the nudge as its own context row and return the record's fields. */
export function appendNudge(session, text, pressure) {
  session.append('user/message', {
    id: crypto.randomUUID(),
    role: 'user',
    content: [{ type: 'text', text: `<system-reminder>\n${text}\n</system-reminder>` }],
    // `summary` is what DSH's context row shows without expanding (its `notice` form).
    source: { kind: 'taskline', form: 'notice', summary: text.split('\n')[0], sections: [{ name: 'taskline-nudge', text }] },
  }, { surfaceOp: 'append' })
  // `totalTokens` is the level growth is measured from until the next fold.
  return { pressure: pressure.ratio ?? 0, atSeq: session.seq, totalTokens: Math.round(pressure.totalTokens) }
}

export { promptTokensOf }
