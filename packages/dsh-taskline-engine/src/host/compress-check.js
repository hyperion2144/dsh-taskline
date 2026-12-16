/**
 * What one `compress` call has to satisfy (task-driven compaction §4.3): every
 * named unit exists and is foldable, the units that pass fold at least a minimum
 * together, and every summary keeps to the length limits. A unit that fails is
 * turned away by itself — it never keeps the other units of the same call from
 * folding. There is NO size check: the unit is the task, whatever its size.
 *
 * Nothing here compares a summary with its unit: how long a summary runs is the
 * model's judgement (ADR 0006). A pure module: no host, no session.
 */
import { fill, RELEASED_SUMMARY, texts } from 'dsh-taskline-core/i18n'
import { isReleased } from './release.js'

export function checkCompress({ requested, index, lines, priceOf }) {
  const rejected = []
  // The settings name these minSummaryLength/maxSummaryLength; a null here means the
  // limits are off, which is not the same as zero.
  const minSummary = Number.isFinite(lines?.minSummaryLength) ? lines.minSummaryLength : 50
  const maxSummary = Number.isFinite(lines?.maxSummaryLength) ? lines.maxSummaryLength : 20000
  const accepted = []
  for (const entry of requested) {
    const unit = index.get(String(entry?.unitId))
    const length = typeof entry?.summary === 'string' ? entry.summary.trim().length : 0
    if (unit === undefined) rejected.push({ unitId: String(entry?.unitId), reason: texts().tools.compressNotFoldable })
    else if (isReleased(entry.summary)) {
      // A marker sentence copied from a released call: name its exact words so the
      // model can connect the refusal to what it sent (review #106).
      rejected.push({ unitId: unit.id, reason: fill(texts().tools.compressReleased, { marker: RELEASED_SUMMARY }) })
    } else if (entry?.discard === true) {
      // A discard folds the unit with NO summary, or with a one-line note: the
      // 50-char floor does not apply (the model judged the unit not worth a
      // summary), the 20000 ceiling does. Its real chars still count toward the
      // batch minimum — the fold still re-bills the tail once.
      if (typeof entry.summary === 'string' && length > maxSummary) {
        rejected.push({ unitId: unit.id, reason: fill(texts().tools.compressSummaryLength, { id: unit.id, min: 0, max: maxSummary, length }) })
      } else {
        accepted.push({ unit, summary: typeof entry.summary === 'string' ? entry.summary.trim() : '', chars: priceOf(unit), discard: true })
      }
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
