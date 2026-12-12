/**
 * What one `compress` call has to satisfy before anything folds (ADR 0021):
 * every named unit is foldable and sized within the unit ceiling, the units
 * that pass fold at least a minimum together, and every summary keeps to the
 * length limits. A unit that fails is turned away by itself — it never keeps
 * the other units of the same call from folding.
 *
 * Nothing here compares a summary with its unit: how long a summary runs is the
 * model's judgement (ADR 0006). A pure module: no host, no session.
 */
import { MAX_SUMMARY_CHARS, MIN_SUMMARY_CHARS } from 'dsh-taskline-core/summary'
import { fill, texts } from 'dsh-taskline-core/i18n'
import { isReleased } from './release.js'

/**
 * @param requested the call's `units` argument, as the model sent it
 * @param index the plan's unit index: a unit id or an alias to its unit
 * @param lines the engine's lines (core units/protect.js `pressureLines`)
 * @param priceOf (unit) => what the foldable list shows for the unit
 * @param maxUnitChars the unit ceiling (fold.maxUnitChars): a unit over it is
 *   not foldable until the model splits the task (ADR 0021)
 * @param oversized the plan's over-ceiling units ({ taskId, kind, fromSeq, toSeq, chars }):
 *   a name that misses the index but matches one of these is refused with the
 *   split path, not with "not foldable now" (review #84)
 * @returns { accepted, rejected } — `accepted: [{ unit, summary, chars }]`,
 *   `rejected: [{ unitId, reason }]`; a unit in one side is never in the other
 */
export function checkCompress({ requested, index, lines, priceOf, maxUnitChars, oversized = [], charsOf }) {
  const charsIn = (fromSeq, toSeq, fallback) => {
    if (typeof charsOf !== 'function') return fallback
    const measured = Number(charsOf(fromSeq, toSeq))
    return Number.isFinite(measured) ? measured : fallback
  }
  const rejected = []
  // The settings name these minSummaryLength/maxSummaryLength; a null here means the
  // limits are off, which is not the same as zero.
  const minSummary = Number.isFinite(lines?.minSummaryLength) ? lines.minSummaryLength : 50
  const maxSummary = Number.isFinite(lines?.maxSummaryLength) ? lines.maxSummaryLength : 20000
  const accepted = []
  for (const entry of requested) {
    const unit = index.get(String(entry?.unitId))
    // An over-ceiling unit is not offered as a unit at all: name it and say how
    // to make it foldable (a task by splits, a run by gap-split or a claim).
    const oversizedUnit = oversized.find((candidate) => (candidate.taskId === null ? `gap-${candidate.fromSeq}` : candidate.taskId) === String(entry?.unitId))
    const length = typeof entry?.summary === 'string' ? entry.summary.trim().length : 0
    if (unit === undefined && oversizedUnit !== undefined) {
      rejected.push({
        unitId: String(entry?.unitId),
        reason: oversizedUnit.taskId === null
          ? fill(texts().tools.compressGapTooLarge, { id: String(entry?.unitId), chars: charsIn(oversizedUnit.fromSeq, oversizedUnit.toSeq, oversizedUnit.chars), max: maxUnitChars })
          : fill(texts().tools.compressUnitTooLarge, { id: oversizedUnit.taskId, chars: charsIn(oversizedUnit.fromSeq, oversizedUnit.toSeq, oversizedUnit.chars), max: maxUnitChars }),
      })
    } else if (unit === undefined) rejected.push({ unitId: String(entry?.unitId), reason: texts().tools.compressNotFoldable })
    else if (isReleased(entry.summary)) {
      // The marker an earlier version of taskline left in a call, copied from there.
      rejected.push({ unitId: unit.id, reason: texts().tools.compressReleased })
    } else if (Number.isFinite(maxUnitChars) && charsIn(unit.fromSeq, unit.toSeq, unit.chars) > maxUnitChars) {
      // A unit is never cut (ADR 0021): it folds whole or not at all, and the
      // way to make it foldable is to split the task the model drew the parts for.
      rejected.push({ unitId: unit.id, reason: fill(texts().tools.compressUnitTooLarge, { id: unit.id, chars: charsIn(unit.fromSeq, unit.toSeq, unit.chars), max: maxUnitChars }) })
    } else if (typeof entry.summary !== 'string' || (minSummary !== null && (length < minSummary || length > maxSummary))) {
      // A summary that WAS sent but is the wrong type or size is the model's to fix.
      rejected.push({ unitId: unit.id, reason: fill(texts().tools.compressSummaryLength, { id: unit.id, min: minSummary ?? 0, max: maxSummary ?? 0, length }) })
    } else {
      // The price is CHARS: the minimum a call folds is billion-context's
      // minCompressRangeChars, measured the way the provider sees text.
      accepted.push({ unit, summary: entry.summary.trim(), chars: priceOf(unit) })
    }
  }
  // One call folds at least a minimum: a smaller fold re-bills the tail behind
  // it for more than it takes off the requests after it. The units that passed
  // the checks are the ones measured.
  const totalChars = accepted.reduce((sum, item) => sum + (Number(item.chars) || 0), 0)
  if (accepted.length > 0 && lines.minCompressChars !== null && totalChars < lines.minCompressChars) {
    const reason = fill(texts().tools.compressTooLittle, { tokens: totalChars, min: lines.minCompressChars })
    return { accepted: [], rejected: accepted.map(({ unit }) => ({ unitId: unit.id, reason })) }
  }
  return { accepted, rejected }
}
