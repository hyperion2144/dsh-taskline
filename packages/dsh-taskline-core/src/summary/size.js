/**
 * Summary length, as billion-context bounds it (`minSummaryLength` and
 * `maxSummaryLength`): 50 characters at least, 20000 at most. Detail is
 * guaranteed by the content checklist in the summary spec; length follows
 * what there is to record, never a share of the unit (billion-context:
 * "Compress by need, not by percentage").
 */

/** A summary under this many characters is refused: it cannot hold the record. */
export const MIN_SUMMARY_CHARS = 50
/** A summary over this many characters is refused: it is copying the unit. */
export const MAX_SUMMARY_CHARS = 20000
