/**
 * The forced fold: what still folds when normal protection leaves too little
 * (ADR 0009).
 *
 * Two levels, each the fallback for the one before:
 *   `share`  — only the stock engine's retain window stays verbatim
 *              (`RETAIN_SHARE` of the context window, never splitting a tool pair);
 *   `recent` — only the last `recentCount` positions stay.
 * Everything before what stays is offered as units that tile the span with no
 * gap: the units the normal plan offers inside it keep their id and their
 * attribution, and what no unit covers — an open task's turns, the current
 * turn, rows the harness injected — becomes `forced-span` units, attributed to
 * the task that covers them. One transaction can then replace the whole span
 * and the record still names every node it took.
 */

import { PROTECT_LIMITS, RETAIN_SHARE } from './protect.js'

export const FORCED_KIND = 'forced-span'

/**
 * A forced unit is cut at this size where a tool pair is closed, so one
 * summary request stays inside what a model can answer in one go.
 */
export const FORCED_UNIT_TOKENS = 100000

const sum = (tokens, from, to) => {
  let total = 0
  for (let index = from; index <= to; index += 1) total += tokens[index] ?? 0
  return total
}

/** The one task that covers every position of a run, or null. */
function ownerOf(taskAt, from, to) {
  const owner = taskAt[from]
  if (owner === null || owner === undefined) return null
  for (let index = from + 1; index <= to; index += 1) {
    if (taskAt[index] !== owner) return null
  }
  return owner
}

/**
 * @param input.nodes surface seqs in order
 * @param input.tokens token count per position
 * @param input.units every unit the normal plan offers (units and re-fold groups)
 * @param input.taskAt the task covering each position, or null
 * @param input.heads whether each position is a system or developer head
 * @param input.excerptAt(from, to) a short excerpt of a span, or null
 * @param input.titleOf(taskId) a task's title
 * @param input.level 'share' | 'recent'
 * @param input.contextWindow model context window (the `share` level)
 * @param input.limits overrides for the constants (tests)
 * @param input.maxUnitTokens FORCED_UNIT_TOKENS
 * @param input.isBalancedBefore(position) whether a replacement may start here
 * @param input.isBalancedAfter(seq) whether a replacement may end at this seq
 * @param input.headGroupFrom first position of the latest turn's head
 *   (units/plan.js), which never folds by force; -1 for none
 * @param input.headGroupTo last position of that head
 * @param input.needTokens what the caller still has to reclaim; when the retain
 *   boundary runs through a block of tool calls, the cut in front of the block is
 *   taken only when it reaches this much — otherwise the block folds whole (0:
 *   always the cut in front)
 * @returns { from, to, keepFrom, units } — the foldable span as positions, the
 *   first position that stays, and the units tiling it oldest first — or null
 *   when nothing lies before what stays
 */
export function retainUnits(input) {
  const { nodes, tokens, units, taskAt, heads, excerptAt, titleOf, level, contextWindow, isBalancedBefore, isBalancedAfter } = input
  const checkpoints = input.checkpoints === undefined ? null : new Set(input.checkpoints)
  const budget = { ...PROTECT_LIMITS, ...input.limits }
  const maxUnitTokens = input.maxUnitTokens ?? FORCED_UNIT_TOKENS
  const n = nodes.length
  // The initial system message is never replaced (the transaction refuses it).
  const start = heads[0] === true ? 1 : 0
  if (n - start < 2) return null

  // Where what stays begins: walked back from the end until it is large enough.
  let keepFrom = start
  if (level === 'recent' || !(Number.isFinite(contextWindow) && contextWindow > 0)) {
    keepFrom = Math.max(start, n - budget.recentCount)
  } else {
    const retainTokens = Math.round(contextWindow * RETAIN_SHARE)
    let kept = 0
    for (let index = n - 1; index >= start; index -= 1) {
      kept += tokens[index] ?? 0
      keepFrom = index
      if (kept >= retainTokens) break
    }
    // The whole surface is smaller than the retain window.
    if (kept < retainTokens) return null
  }
  if (keepFrom <= start) return null


  // The head of the latest turn stays (units/plan.js): the harness regenerates
  // those rows as soon as they leave the surface. A span folds what lies before
  // the head, or what lies after it — never across it.
  const headFrom = input.headGroupFrom ?? -1
  const headTo = input.headGroupTo ?? -1
  // One balanced cut of the span, walking back from the retain boundary so the
  // newest tokens stay verbatim. When a tool pair is open at the boundary — a
  // block of tool calls the boundary runs through has no cut inside it — the
  // first balanced cut behind the boundary folds that block whole. Either way
  // the last node stays on the surface, and the head of the latest turn too.
  const cut = (end, forward) => {
    let to = end
    if (forward) {
      while (to < n - 1 && !isBalancedAfter(nodes[to])) to += 1
      if (to > n - 2) return null
    } else {
      while (to > start && !isBalancedAfter(nodes[to])) to -= 1
    }
    let from = start
    while (from <= to && !(isBalancedBefore?.(from) ?? true)) from += 1
    if (from > to) return null
    if (headTo >= from && headFrom <= to) {
      if (headFrom > from) {
        to = headFrom - 1
        while (to > from && !isBalancedAfter(nodes[to])) to -= 1
      } else {
        from = Math.max(from, headTo + 1)
        while (from <= to && !(isBalancedBefore?.(from) ?? true)) from += 1
      }
      if (from > to) return null
    }
    return { from, to }
  }
  const inFront = cut(keepFrom - 1, false)
  let span = inFront
  if (!isBalancedAfter(nodes[keepFrom - 1])) {
    // The boundary runs through a block of tool calls. Folding what lies in
    // front of it keeps the block whole; taken only when that reaches the goal,
    // since the ladder would otherwise stall on it step after step.
    const behind = cut(keepFrom, true)
    const mass = (candidate) => (candidate === null ? -1 : sum(tokens, candidate.from, candidate.to))
    if (behind !== null && mass(inFront) < (input.needTokens ?? 0)) span = behind
  }
  if (span === null) return null
  const { from, to } = span
  const held = new Array(n).fill(false)
  const inside = []
  for (const unit of units) {
    // A unit the cut runs through stays with the normal plan: the part of it
    // inside the span folds as a forced unit under its task.
    if (unit.fromPos >= from && unit.toPos <= to) inside.push(unit)
  }
  // The units must tile the span: one nested in another (a large tool result
  // the exempt rule offers inside its own task) would be summarized twice.
  const outermost = inside.filter((unit) => !inside.some((other) => other !== unit && other.fromPos <= unit.fromPos && other.toPos >= unit.toPos
    && (other.fromPos < unit.fromPos || other.toPos > unit.toPos || other.id < unit.id)))
  for (const unit of outermost) {
    for (let index = unit.fromPos; index <= unit.toPos; index += 1) held[index] = true
  }
  // A span of bare checkpoints only — summaries already written, too small to
  // re-fold as a group — has nothing left to fold.
  if (outermost.length === 0 && checkpoints !== null) {
    let bare = true
    for (let index = from; index <= to; index += 1) {
      if (!checkpoints.has(index)) {
        bare = false
        break
      }
    }
    if (bare) return null
  }

  const forced = []
  for (let index = from; index <= to;) {
    if (held[index]) {
      index += 1
      continue
    }
    let end = index
    while (end + 1 <= to && !held[end + 1]) end += 1
    // One forced unit per piece of the run, cut where a tool pair is closed, at
    // the token size one summary request can answer in one go. Tasks are never
    // cut: the units the plan holds (closed tasks, gaps, open heads) tile their
    // own spans, and only uncovered runs — the open turn, injected rows, leftovers
    // no unit covers — are tiled here (ADR 0021, 2026-12-15: the engine does not
    // divide a task).
    let pieceFrom = index
    let pieceTokens = 0
    for (let cursor = index; cursor <= end; cursor += 1) {
      pieceTokens += tokens[cursor] ?? 0
      const last = cursor === end
      const cut = !last && pieceTokens >= maxUnitTokens && isBalancedAfter(nodes[cursor]) && (isBalancedBefore?.(cursor + 1) ?? true)
      if (!last && !cut) continue
      const owner = ownerOf(taskAt, pieceFrom, cursor)
      forced.push({
        id: `forced-${nodes[pieceFrom]}`,
        kind: FORCED_KIND,
        taskId: owner,
        title: owner === null ? (excerptAt(pieceFrom, cursor) ?? '保留段之前的内容') : (titleOf(owner) ?? '强制折叠'),
        fromSeq: nodes[pieceFrom],
        toSeq: nodes[cursor],
        fromPos: pieceFrom,
        toPos: cursor,
        tokens: sum(tokens, pieceFrom, cursor),
      })
      pieceFrom = cursor + 1
      pieceTokens = 0
    }
    index = end + 1
  }

  return { from, to, keepFrom, units: [...outermost, ...forced].sort((left, right) => left.fromPos - right.fromPos) }
}
