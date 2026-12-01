/**
 * Block operations (bili's acp_retire / acp_rewrite, gated by `compress.blockOps`):
 * retire one fold record's summary from the context, or rewrite it in place.
 * Both replace the checkpoint row itself — the log keeps the original — and
 * keep the row's source, so planning, the tier masses and the fold page read
 * the checkpoint exactly as before. A retired row keeps pointing at recall;
 * a rewritten row keeps the record's `## unitId` heading, so the attribution
 * and `splitSections` still work.
 */

/** The row a retire leaves: a pointer to recall, in place of the summary. */
export function retireRow(unitId) {
  return `[taskline] retired ${unitId}: the summary was taken out of the context; recall({ unitId: "${unitId}" }) returns it.`
}

export const RETIRED_PATTERN = /^\[taskline\] retired /

/** The text behind a checkpoint row. */
export function checkpointTextOf(event) {
  const content = event?.data?.content
  if (Array.isArray(content)) return content.map((block) => (block?.type === 'text' ? String(block.text ?? '') : '')).join('\n')
  return typeof content === 'string' ? content : ''
}

/**
 * The rewritten checkpoint: the original heading when the row has one, else
 * one built from the record, above the new summary.
 */
export function rewriteRow(event, record, summary) {
  const lines = checkpointTextOf(event).split('\n')
  const heading = /^##\s/.test(lines[0] ?? '') ? lines[0] : `## ${record.unitId}${record.title ? ` ${record.title}` : ''}`
  return `${heading}\n${String(summary ?? '').trim()}`
}
