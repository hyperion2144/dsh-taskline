/**
 * Checkpoint framing, ported from DSH's compaction-basic summarizer so the
 * messages taskline writes are byte-compatible with what DSH's own engine
 * produces (the chat UI, token-meter shadow pricing and trajectory all read it).
 */

export const SUMMARY_OPEN_TAG = '<compacted-summary>'
export const SUMMARY_CLOSE_TAG = '</compacted-summary>'

export const CHECKPOINT_PREAMBLE =
  'This is an automatically generated checkpoint condensing an earlier span of the conversation to free up context. Treat the captured context as established background and build on it without restating it. Continue the task directly from the messages that follow, without acknowledging this checkpoint.'

/**
 * Wrap safe text-only summary blocks in the durable checkpoint framing. The
 * optional `context` line (the covered seq range, the task ids) is appended to
 * the preamble so the model can match a checkpoint in the context to a unit in
 * a nudge — the messages themselves carry no seq numbers (review #109-1).
 */
export function frameSummary(summary, context) {
  const head = context === undefined || context === null || context === ''
    ? CHECKPOINT_PREAMBLE
    : `${CHECKPOINT_PREAMBLE}\n${context}`
  return [
    { type: 'text', text: `${head}\n\n${SUMMARY_OPEN_TAG}` },
    ...summary,
    { type: 'text', text: SUMMARY_CLOSE_TAG },
  ]
}

/** Text of the summary blocks alone (what a fold record shows and prices). */
export function summaryText(summary) {
  return summary.filter((block) => block?.type === 'text').map((block) => block.text).join('\n')
}
