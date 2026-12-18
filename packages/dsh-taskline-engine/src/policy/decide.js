/**
 * What the step does below the hard line: a billion-context nudge decision
 * (ADR 0015, kernel compress.ts decideNudge). Pure.
 *
 * Order: the pressure band (usage at/above the band share) bypasses the growth
 * gate and the cadence, gated on the minimum benefit; an estimate-grade meter
 * defers it a couple of steps (the phantom-pressure guard). The escalation band
 * (just below the band) points the model at a distillation tier holding at least
 * half the tier-1 threshold. The growth gate asks for a real step of growth,
 * then arbitrates: tier 1 by default, a distillation tier when its own mass
 * crossed its threshold and exceeds tier 1's, or when the block count triggers
 * fire. A tier-1 channel proven not to drain lets a qualified distillation tier
 * fire ahead of it. The engine never folds below the hard line by itself; this
 * only decides whether a nudge goes out and which tier it names.
 *
 * @param options.lines pressureLines output (bands, step, tier thresholds, growth floor, minBenefit)
 * @param options.usage total / context window, or null when unknown
 * @param options.growth total minus the last nudge's low-water level (0 when none)
 * @param options.firstSight the session has never been nudged and arrives with mass ready
 * @param options.nudgeShown a nudge row is still in the context (never stack a second)
 * @param options.masses { t1, t2, t3, counts: { 1, 2 } } — tier masses in tokens
 * @param options.settings resolved settings (the compress section)
 * @param options.t1Stalled tier-1's last fire was answered by less than half the offered mass
 * @param options.estimateStreak consecutive estimate-grade steps before this one
 * @returns null (quiet) or `{ tier, emergency, escalation, reason }`
 * @param options.lastNudge the last nudge record (its `totalTokens` is the level when it was sent)
 * @param options.levelAfter the lowest level the context has stood at since that nudge (nudge/state.js); growth and the bands measure from min(totalTokens, levelAfter)
*/

import { NUDGE_MAJOR } from '../nudge/state.js'

// billion-context nudge.minContextLimitPct (0.45): the nudge fires only when
// usage has reached this share of the window.
const MIN_CONTEXT_PCT = 0.45
export function decideNudge({ lines, usage, growth = 0, firstSight = false, nudgeShown = false, lastNudge = null, levelAfter = undefined, count = 0, masses, settings, t1Stalled = false, estimateStreak = 0 }) {
  if (lines.bandTokens === null || usage === null) return null
  // usage arrives as a ratio of the window; the bands are token counts.
  const used = usage * (lines.contextWindow ?? 0)
  const compress = settings.compress
  const tiers = lines.tierTokens
  const tiersOn = compress.tiers !== false
  // An unanswered nudge whose row is still on the surface keeps quiet on small
  // changes (every step adds a little output; counting that as growth made the
  // notice fire on every step). It speaks again when usage newly enters the
  // pressure or emergency band, or when the context has grown a whole growth
  // step (50k tokens by default) since that nudge's snapshot. The row being
  // folded away clears `nudgeShown`, and the normal gate below re-arms from
  // scratch.
  //
  // The baseline is the LOWEST level since that nudge, not the total when it
  // was sent (review #116). A fold after the nudge brings the total down; the
  // space it freed has to fill before another reminder, so growth counts from
  // the low point — `growth` already does (engine.js, review #113) — and a band
  // A reminder left by another major version (0.2.x on a session upgraded in
  // place) names units that no longer exist in the current plan; its silence
  // rules must not gate the new version's first reminder (PR review).
  if (nudgeShown && Number(lastNudge?.major) === NUDGE_MAJOR) {
    const sentAt = Number(lastNudge?.totalTokens)
    const low = Number.isFinite(levelAfter) && levelAfter > 0 ? levelAfter : Number.NaN
    const baseline = Number.isFinite(sentAt) && sentAt > 0 ? (Number.isFinite(low) ? Math.min(sentAt, low) : sentAt) : low
    const crossed = (threshold) => used >= threshold && !(baseline >= threshold)
    const grew = growth >= lines.stepTokens
    if (!(crossed(lines.bandTokens) || crossed(lines.emergencyTokens) || grew)) return null
  }


  const distill = (tier, why) => ({ tier, emergency: false, escalation: false, reason: why })

  // Pressure band: usage at/above the band (the emergency share is above it, so
  // it lands here too and only changes the voice). Bypasses growth and cadence;
  // gated on the minimum benefit. An estimate-grade meter defers while the
  // phantom-pressure guard allows it.
  if (used >= lines.bandTokens) {
    const emergency = used >= lines.emergencyTokens
    const hold = compress.maxEstimateHoldRounds ?? 2
    if (estimateStreak > 0 && estimateStreak <= hold) return null
    const candidates = []
    if (!(t1Stalled && Math.max(masses.t2, masses.t3) >= lines.minBenefit)) candidates.push(1)
    if (tiersOn) candidates.push(2, 3)
    let best = null
    let bestMass = 0
    for (const tier of candidates) {
      const mass = masses[`t${tier}`] ?? 0
      if (mass > bestMass) { bestMass = mass; best = tier }
    }
    if (best === null || bestMass < lines.minBenefit) return null
    return { tier: best, emergency, escalation: false, reason: `${emergency ? 'EMERGENCY' : 'OVER-LIMIT'}: max pending ${bestMass}, usage ${Math.round(usage * 100)}%` }
  }

  // Escalation band: usage just below the band. A distillation tier holding at
  // least half the tier-1 threshold gets the nudge, the heavier one wins ties.
  // Re-checked every step: a model that ignores it simply re-receives it.
  if (tiersOn && used >= lines.escalationTokens) {
    const halfT1 = Math.round(tiers[1] * 0.5)
    const t2ok = masses.t2 >= halfT1
    const t3ok = masses.t3 >= halfT1
    if (t2ok || t3ok) {
      const tier = t3ok && masses.t3 >= masses.t2 ? 3 : 2
      return { tier, emergency: false, escalation: true, reason: `ESCALATION T${tier}: usage ${Math.round(usage * 100)}%, pending T1 ${masses.t1} T2 ${masses.t2} T3 ${masses.t3}` }
    }
  }

  // billion-context firstSightMassReady (#194): the nudge fires only when
  // usage has reached minContextLimitPct (45% of the window) — the context
  // must be meaningfully full before the reminder fires, not on the first
  // few percent of a fresh session (PR review, 2026-12-17).
  if (used < lines.contextWindow * MIN_CONTEXT_PCT) return null
  // Growth gate: a real step of growth since the last nudge's low-water mark.
  if (growth < lines.growthFloorTokens && !firstSight) return null
  // The tier-1 channel proven not to drain: a qualified distillation tier may
  // fire ahead of it, without the dominance requirement.
  if (t1Stalled && tiersOn && masses.t3 >= tiers[3] && masses.t3 > masses.t2) return distill(3, `T1 harvest stall: T3 pending ${masses.t3}`)
  if (t1Stalled && tiersOn && masses.t2 >= tiers[2]) return distill(2, `T1 harvest stall: T2 pending ${masses.t2}`)
  if (masses.t1 >= tiers[1]) return { tier: 1, emergency: false, escalation: false, reason: `T1 effective ${masses.t1} >= ${tiers[1]}, growth ${growth}` }
  if (tiersOn) {
    const t2Count = masses.counts?.[1] ?? 0
    const t3Count = masses.counts?.[2] ?? 0
    if (t2Count >= compress.tier2Trigger || (masses.t2 >= tiers[2] && masses.t2 > masses.t1)) return distill(2, `T2 distill ready: ${t2Count} tier-1 blocks, pending ${masses.t2}`)
    if (t3Count >= compress.tier3Trigger || (masses.t3 >= tiers[3] && masses.t3 > masses.t2 && masses.t3 > masses.t1)) return distill(3, `T3 condense ready: ${t3Count} tier-2 blocks, pending ${masses.t3}`)
  }
  // First sight bypasses the growth floor only: the tier arbitration above still
  // decides; nothing qualified, nothing to say.
  return null
}
/**
 * Group the units the model named into runs that may share one transaction.
 *
 * A batch is one replacement from its first unit's start to its last unit's
 * end, so two named units may share a batch only when nothing foldable sits
 * between them on the SURFACE. A unit the plan offers and the model did not
 * name would be replaced without a summary — unrecoverable by recall, still
 * `none` in the tree — so a run ends wherever such a unit lies in the way.
 * "In the way" is judged by surface position, never by seq: a re-fold group's
 * seq is the seq of its last checkpoint, which was written long after the
 * content it stands for and so sorts far past the units it actually sits
 * between (review #55). A unit is in the way when it reaches past the run's last
 * unit or starts before the next one: task boundaries share their anchor position,
 * and a tool-pair extension can make two spans overlap by a node.
 *
 * With `fillGaps` on, an unnamed unit in the way no longer ends the run: it
 * joins it, and the engine writes its section of the checkpoint (the model's
 * sections stand). One replacement still; the model is told which units the
 * engine folded for it.
 *
 * @param named the units the model named, any order
 * @param offered every unit the plan offers right now (units and re-fold groups)
 * @param options.fillGaps let unnamed units in the way join the run (engine-written)
 * @param options.obstacles checkpoint positions; one between two named units that no
 *   unit of the run covers ends the run (a prior summary stays)
 * @returns runs in surface order, each `{ units, filled }`: `units` in surface
 *   order, `filled` the ids among them the model did not name
 */
export function groupRuns(named, offered, { fillGaps = false, obstacles = [] } = {}) {
  const sorted = [...named].sort((left, right) => left.fromPos - right.fromPos)
  const runs = []
  let current = null
  for (const unit of sorted) {
    if (current === null) {
      current = { units: [unit], filled: [] }
      continue
    }
    const last = current.units[current.units.length - 1]
    const held = new Set(current.units.map((entry) => entry.id))
    // In the way: an offered unit that reaches past the run's last unit or starts
    // before this one, and is neither. Units that merely touch (task boundaries
    // share their anchor position, and a tool-pair extension can make two spans
    // overlap by a node) are in the way as much as units with a gap between them.
    const inTheWay = offered
      .filter((entry) => !held.has(entry.id) && entry.id !== unit.id && entry.toPos > last.toPos && entry.fromPos < unit.fromPos)
      .sort((left, right) => left.fromPos - right.fromPos)
    // A checkpoint between the two units that no unit of the run covers is a
    // prior summary: replacing it would lose it, so the run ends before it.
    const blocked = obstacles.some((position) => position > last.toPos && position < unit.fromPos)
    if (blocked || (inTheWay.length > 0 && !fillGaps)) {
      runs.push(current)
      current = { units: [unit], filled: [] }
      continue
    }
    // The engine fills the gap: the unnamed units join this run in surface order.
    for (const entry of inTheWay) {
      current.units.push(entry)
      current.filled.push(entry.id)
    }
    current.units.push(unit)
  }
  if (current !== null) runs.push(current)
  for (const run of runs) run.units.sort((left, right) => left.fromPos - right.fromPos)
  return runs
}

/**
 * Extend a batch's span to the protected window by absorbing what lies in the way.
 *
 * The nodes between the batch's last unit and the window are unprotected history
 * too. Left out, they stay as an unchanged tail after the replacement — which the
 * provider re-bills all the same, because the cache misses everything after the
 * first changed byte. Every unit the plan offers inside the reached span JOINS
 * the batch, so the record names all it replaced and each keeps its own
 * attribution. Everything is decided by surface position, never by seq: a unit's
 * seqs need not ascend with its positions (two checkpoints written in the other
 * order). The span ends at the furthest balanced cut before the window and
 * before the first checkpoint position no unit of the batch covers (a prior
 * summary stays) that does not cut through a unit the batch does not hold:
 * such a unit would be half replaced with no record of its own. When no cut
 * qualifies, the span ends at the batch's own last unit; when that end lies
 * inside such a unit too, the batch waits for a round that takes it whole.
 * A unit the span overlaps joins the batch whole (the span grows back to
 * the unit's own start), so no unit is ever half replaced.
 * @param batch units, any order
 * @param nodes surface seqs in order
 * @param windowEnd the first protected node's seq, or undefined
 * @param balancedAfter(seq) whether a replacement may end at this seq
 * @param offered every unit the plan offers right now
 * @param obstacles checkpoint positions
 * @returns { batch, end } — the batch in surface order with the absorbed units,
 *   and the seq the replacement ends at
 */
export function reachWindow(batch, nodes, windowEnd, balancedAfter, offered = [], obstacles = []) {
  // Everything by surface position: a unit's seqs need not ascend with its
  // positions (two checkpoints written in the other order).
  const pos = (entry, side) => {
    const seq = side === 'from' ? entry.fromSeq : entry.toSeq
    const direct = nodes.indexOf(seq)
    if (direct !== -1) return direct
    const known = side === 'from' ? entry.fromPos : entry.toPos
    return Number.isFinite(known) && nodes[known] === seq ? known : -1
  }
  const placed = (entries) => entries
    .map((entry) => ({ entry, from: pos(entry, 'from'), to: pos(entry, 'to') }))
    .filter((item) => item.from !== -1 && item.to !== -1)
    .sort((left, right) => left.from - right.from || left.to - right.to)
  const ordered = placed(batch)
  if (ordered.length === 0) return { batch, end: batch[batch.length - 1].toSeq }
  const first = ordered[0]
  const last = ordered[ordered.length - 1]
  const windowPos = windowEnd === undefined ? -1 : nodes.indexOf(windowEnd)
  const bound = Math.min(windowPos, obstacles.find((position) => position > last.to) ?? Number.MAX_SAFE_INTEGER)
  const held = new Set(ordered.map((item) => item.entry.id))
  // Units of the plan the batch does not hold: the end may not cut through one.
  const around = placed(offered).filter((item) => !held.has(item.entry.id))
  const cutsThrough = (position) => around.some((item) => item.from <= position && item.to > position)
  let endPos = -1
  for (let index = bound - 1; index >= last.to; index -= 1) {
    if (balancedAfter(nodes[index]) && !cutsThrough(index)) {
      endPos = index
      break
    }
  }
  // No balanced cut: the batch's own end, unless that lies inside a unit the
  // batch does not hold — then the batch waits for a round that takes it whole.
  if (endPos === -1) {
    if (cutsThrough(last.to)) return { batch: [], end: undefined }
    endPos = last.to
  }
  // Units the span overlaps that the batch did not hold yet are replaced
  // together with it: they belong in the record and keep their id, in whole —
  // one that reaches past the span's start moves the start back to its own.
  const absorbed = []
  let start = first.from
  for (let grew = true; grew;) {
    grew = false
    for (const item of around) {
      if (absorbed.includes(item) || item.to < start || item.from > endPos) continue
      absorbed.push(item)
      if (item.from < start) start = item.from
      grew = true
    }
  }
  return { batch: [...ordered, ...absorbed].sort((left, right) => left.from - right.from || left.to - right.to).map((item) => item.entry), end: nodes[endPos] }
}

/**
 * Positions where a task no unit covers begins. A span never cuts into a task it
 * does not name — not into a task still open, not into one whose unit the plan
 * does not offer yet: such a task folds whole, later, under its own id. A tool
 * result folded by exemption covers only itself, so its task starts before it and
 * resumes after it.
 * @param nodes surface seqs in order
 * @param taskAt the task covering each position, or null (the plan's `taskAt`)
 * @param units the batch and every unit the plan offers
 * @returns surface positions, ascending
 */
export function uncoveredTaskStarts(nodes, taskAt, units) {
  if (!Array.isArray(taskAt)) return []
  const positionOf = (entry, side) => {
    const seq = side === 'from' ? entry.fromSeq : entry.toSeq
    const direct = nodes.indexOf(seq)
    if (direct !== -1) return direct
    const known = side === 'from' ? entry.fromPos : entry.toPos
    return Number.isFinite(known) && nodes[known] === seq ? known : -1
  }
  const covered = new Set()
  for (const entry of units) {
    const from = positionOf(entry, 'from')
    const to = positionOf(entry, 'to')
    for (let index = Math.max(0, from); index <= to; index += 1) covered.add(index)
  }
  const starts = []
  let previous
  for (let index = 0; index < nodes.length; index += 1) {
    const owner = taskAt[index] ?? null
    const bare = owner !== null && !covered.has(index)
    if (bare && owner !== previous) starts.push(index)
    previous = bare ? owner : undefined
  }
  return starts
}

/**
 * Take the units to fold in one transaction: the first of the queue, plus every
 * later one up to `maxBatchTokens` in total, in the queue's order (oldest first,
 * or newest first for the growth gate). Units need not be adjacent on the surface —
 * nodes too small to be units lie between them — but the run stops where a unit
 * the plan offers lies between two of its units without being part of it: the
 * replacement would swallow it with no summary of its own. Each replacement
 * re-bills the unchanged tail after it, so one batch is one re-bill.
 * @param queue candidates in the order they should fold
 * @param maxBatchTokens batch cap; a single oversized unit folds alone
 * @param offered every unit the plan offers right now; defaults to `queue`
 * @param solo(unit) units that fold alone and end the batch they meet (an exempt
 *   tool result sits inside the protected window: a span from a unit before the
 *   window to one inside it would swallow the window itself)
 * @returns the batch (at least one unit) and its total
 */
export function takeBatch(queue, maxBatchTokens, offered = queue, solo = undefined) {
  const alone = solo ?? (() => false)
  const ready = queue
  if (alone(ready[0])) return { batch: [ready[0]], total: ready[0].tokens ?? 0 }
  const batch = [ready[0]]
  let total = ready[0].tokens ?? 0
  for (let index = 1; index < ready.length; index += 1) {
    const next = ready[index]
    if (total + (next.tokens ?? 0) > maxBatchTokens) break
    // A unit the plan offers between the batch's last unit and this one is not
    // in the batch (too small for the engine, or capped out): the batch ends
    // here so the replacement does not swallow it.
    // Judged by surface position (a re-fold group's seq sorts past the units it
    // sits between); task boundaries share their anchor position.
    const held = new Set(batch.map((entry) => entry.id))
    if (alone(next)) break
    // The span one replacement would cover for this batch plus `next`: an
    // offered unit that lies inside it and is not held would be swallowed by
    // that replacement with no summary of its own. Judged by surface position
    // (a re-fold group's seq sorts past the units it sits between). A unit that
    // only shares the span's edge — the close/create message pair two
    // neighbouring tasks both start or end on — is not swallowed: the span ends
    // at the batch's own last unit, and reachWindow ends before any other unit
    // it would cut through (headless absorb r50: judged by overlap, a chain of
    // neighbours sharing anchors never formed a batch, and the engine folded
    // nothing of it).
    const from = Math.min(...batch.map((entry) => entry.fromPos), next.fromPos)
    const to = Math.max(...batch.map((entry) => entry.toPos), next.toPos)
    if (offered.some((entry) => !held.has(entry.id) && entry.id !== next.id && entry.fromPos >= from && entry.toPos <= to)) break
    batch.push(next)
    total += next.tokens ?? 0
  }
  return { batch, total }
}

/**
 * Fold the candidates in the given order until the measured total drops below the target.
 * Units up to the batch cap are folded as one batch (one transaction, one summary
 * call); a batch that fails is retried unit by unit, so one bad unit does not
 * hold the others back. The cap is raised to what this fold still has to
 * remove: one pressure event folds down to the target in as few transactions
 * as possible, each one re-billing the unchanged tail once.
 * @param options.candidates units in the order they should fold (oldest first for
 *   the hard line and `/compact`; newest first for the growth gate)
 * @param options.measure() current total tokens
 * @param options.targetTokens stop once below this
 * @param options.minOne fold at least one even when already below target
 * @param options.maxBatchTokens largest batch (tokens); default 100000
 * @param options.foldUnit(unitOrBatch, signal) performs the transaction
 * @returns { folded, failed, last }
 * @param options.replan() fresh candidates after each fold (units oldest first)
 * @param options.offered() every unit the plan offers right now (units and re-fold
 *   groups); a batch never reaches across one it does not hold
 * @param options.solo(unit) units that fold alone (`takeBatch`)
 */
export async function foldOldest(options) {
  const { candidates, measure, targetTokens, minOne, foldUnit, signal, replan, maxBatchTokens = 100000 } = options
  const offeredOf = options.offered ?? (() => candidates)
  const folded = []
  const failed = []
  const attempted = new Set()
  // Every batch is formed from a fresh plan once a fold has landed: a fold
  // replaces a range with one checkpoint, which moves every seq behind it, so
  // a candidate kept from before would carry a stale span.
  let current = [...candidates]
  const refresh = () => {
    if (replan === undefined) return
    const next = replan().filter((entry) => !attempted.has(entry.id))
    // Keep the units still offered with their current spans; a unit the new
    // plan no longer lists is done (or protected) and is not tried again.
    const ids = new Set(next.map((entry) => entry.id))
    current = next
    return ids
  }
  for (; ;) {
    if (current.length === 0) break
    if (measure() < targetTokens && !(minOne && folded.length === 0)) break
    // One batch covers what this fold still has to remove, so the whole event
    // lands in one transaction when the candidates allow it.
    const need = Math.max(0, measure() - targetTokens)
    const { batch } = takeBatch(current, Math.max(maxBatchTokens, need), offeredOf(), options.solo)
    // The whole batch is tried first; once it failed, the units are tried one
    // by one and recorded by themselves, while the total is still above the
    // target.
    const groups = [batch, ...batch.map((entry) => [entry])]
    let landed = false
    for (let index = 0; index < groups.length; index += 1) {
      const group = groups[index]
      const fresh = group.filter((entry) => !attempted.has(entry.id))
      if (fresh.length === 0) continue
      const whole = fresh.length === group.length ? group : fresh
      // Retries go on while the total is above the target; a fold that brought
      // it down ends the batch (the outer loop re-checks before the next one).
      if (index > 0 && folded.length + failed.length > 0 && measure() < targetTokens && !(minOne && folded.length === 0)) break
      try {
        const outcome = await foldUnit(whole.length === 1 ? whole[0] : whole, signal)
        // The fold may have absorbed units the batch did not hold (the span to
        // the protected window covers them): they are folded all the same.
        const covered = Array.isArray(outcome?.folded) ? outcome.folded : []
        folded.push({ unit: whole[0], batch: whole, outcome, covered })
        for (const entry of whole) attempted.add(entry.id)
        for (const id of covered) attempted.add(id)
        landed = true
        continue
      } catch (error) {
        if (signal?.aborted === true) throw error
        // A batch none of whose units came out smaller has judged every unit
        // already: retried one by one, each would only be written again.
        if (error?.code === 'NOT_SMALLER' && whole.length > 1) {
          for (const entry of whole) {
            attempted.add(entry.id)
            failed.push({ unit: entry, batch: [entry], error })
          }
          break
        }
        // A batch that fails as a whole is not a failure of its units: they are
        // retried one by one right after, and only those are recorded.
        if (whole.length === 1) {
          attempted.add(whole[0].id)
          failed.push({ unit: whole[0], batch: whole, error })
        }
      }
    }
    // Move past this batch (and whatever it absorbed) before the next round, so a
    // unit the plan still lists but this fold already handled is not picked again.
    const done = new Set(batch.map((entry) => entry.id))
    current = current.filter((entry) => !done.has(entry.id))
    // Every fold replaces a range with one checkpoint: re-plan so the next batch
    // reflects the surface as it is now.
    refresh()
  }
  return { folded, failed, last: folded.length === 0 ? null : folded[folded.length - 1].outcome.result }
}
