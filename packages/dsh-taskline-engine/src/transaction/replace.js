/**
 * Replace one tool result on the surface — the single write path every
 * store-or-cut pass goes through (CCR, prune, absorb, the tasks' shrink):
 * first the shadow record naming what the replacement hides (a bare
 * tool/result replace without it is not applied, review #104), then the
 * replacement row itself. The shadow is priced by the message it hides —
 * `message`, not `replacement`. A host without a message estimator prices
 * it 0 rather than aborting the pass.
 */
export function replaceToolResult(session, seq, event, message, replacement, meter) {
  session.append('compaction/prune', {
    shadowedRange: { start: seq, end: seq },
    shadowedSeqs: [seq],
    shadowedTokenCount: Number(meter?.estimateMessage?.(message)) || 0,
  })
  session.append('tool/result', { ...event.data, message: replacement }, {
    surfaceOp: { op: 'replace', startSeq: seq, endSeq: seq },
    sourceEventSeqs: [seq],
  })
}

