/**
 * The single compaction transaction, ported from DSH compaction-basic
 * `region.ts` (MIT, DeepSeek 2026) because the shipped package only exports
 * the engine class, not this module. Every taskline fold — engine-written or
 * model-written summary — goes through here so the durable event shape stays
 * exactly what DSH produces:
 *   compaction/start → compaction/summary → user/message{replace} → compaction/end
 */
import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

import { frameSummary } from './frame.js'
import { buildSummarizationInput, systemHead } from './input.js'

/** The summary no longer matches the surface it was built from. */
export class SurfaceChangedError extends Error { }

/** Reject a durable unmatched compaction marker. */
function assertCompactionInactive(entryState, stage, platform) {
  if (entryState.unmatchedCompactionStart === undefined
    || (entryState.latestEndSeedSeq !== undefined && entryState.latestEndSeedSeq > entryState.unmatchedCompactionStart.seq)) return
  throw new platform.ManualCompactionError('busy', `${stage}: compaction already in progress; the session compaction lock is already active`)
}

/** Open-turn, unmatched-compaction, and latest seed-boundary state, read from the log. */
export function inspectCompactionEntryState(session) {
  let openTurn = null
  let openTurnStateKnown = false
  let unmatchedCompactionStart
  let compactionEntryStateKnown = false
  let latestEndSeedSeq
  // Scanned through the loaded snapshot: a replayed session answers `eventAt`
  // undefined for segments it has not loaded yet.
  const events = (typeof session.snapshotEvents === 'function' ? session.snapshotEvents() : []).filter((event) => typeof event?.seq === 'number')
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event.seq >= session.seq) continue
    if (latestEndSeedSeq === undefined && event.type === 'session/end-seed') latestEndSeedSeq = event.seq
    if (!compactionEntryStateKnown) {
      if (event.type === 'compaction/start') {
        unmatchedCompactionStart = event
        compactionEntryStateKnown = true
      } else if (event.type === 'compaction/end') {
        compactionEntryStateKnown = true
      }
    }
    if (!openTurnStateKnown) {
      if (event.type === 'turn/start') {
        openTurn = event.data?.turn ?? null
        openTurnStateKnown = true
      } else if (event.type === 'turn/end') {
        openTurnStateKnown = true
      }
    }
    if (openTurnStateKnown && compactionEntryStateKnown && latestEndSeedSeq !== undefined) break
  }
  return { openTurn, unmatchedCompactionStart, latestEndSeedSeq }
}

/** Validate one requested surface-position span before asynchronous work begins. */
export function validateSurfaceRegion(session, start, end, platform) {
  const nodes = session.surface.nodes
  const startIdx = nodes.indexOf(start)
  const endIdx = nodes.indexOf(end)
  if (startIdx === -1) throw new Error(`compactRegion: start seq ${start} not found in surface`)
  if (endIdx === -1) throw new Error(`compactRegion: end seq ${end} not found in surface`)
  if (startIdx > endIdx) {
    throw new Error(`compactRegion: start seq ${start} (position ${startIdx}) is after end seq ${end} (position ${endIdx}) on the surface`)
  }
  if (startIdx === 0 && systemHead(session, nodes[0]) !== undefined) {
    throw new Error('compactRegion: the selected range includes the protected initial system message')
  }
  if (!platform.toolPairingBalancedBefore(session, nodes[startIdx])) {
    throw new Error(`compactRegion: start seq ${start} is not a balanced boundary (would split a step's tool-call/result pair)`)
  }
  if (!platform.toolPairingBalancedAfter(session, nodes[endIdx])) {
    throw new Error(`compactRegion: end seq ${end} is not a balanced boundary (would split a step, or the step is still open)`)
  }
  return { start, end, startIdx, endIdx, shadowedSeqs: nodes.slice(startIdx, endIdx + 1) }
}

function prepareCompaction(dependencies, session, selection) {
  const measurement = dependencies.meter.measure(session)
  const selectedNodes = measurement.nodes.slice(selection.startIdx, selection.endIdx + 1)
  if (selectedNodes.length !== selection.shadowedSeqs.length
    || selectedNodes.some((node, index) => node.seq !== selection.shadowedSeqs[index])) {
    throw new SurfaceChangedError('compaction: selected surface changed before summarization began')
  }
  return {
    ...selection,
    measurement,
    selectedNodes,
    shadowedTokenCount: selectedNodes.reduce((total, node) => total + (node.heuristicTokens ?? node.tokens ?? 0), 0),
    shadowedRouteTokenCount: selectedNodes.reduce((total, node) => total + (node.tokens ?? 0), 0),
    input: buildSummarizationInput(session, selection.shadowedSeqs),
  }
}

function assertWholeSurfaceUnchanged(dependencies, session, prepared) {
  const current = dependencies.meter.measure(session)
  if (!isDeepStrictEqual(current.nodes, prepared.measurement.nodes)) {
    throw new SurfaceChangedError('compaction: session surface changed during summarization')
  }
}

function assertSelectedSpanStable(dependencies, session, prepared) {
  let current
  try {
    current = validateSurfaceRegion(session, prepared.start, prepared.end, dependencies.platform)
  } catch (error) {
    throw new SurfaceChangedError('compaction: the selected span is no longer a valid replacement target', { cause: error })
  }
  if (!isDeepStrictEqual([...current.shadowedSeqs], [...prepared.shadowedSeqs])) {
    throw new SurfaceChangedError('compaction: the selected span changed during summarization')
  }
  const measured = dependencies.meter.measure(session).nodes.slice(current.startIdx, current.endIdx + 1)
  if (!isDeepStrictEqual(measured, prepared.selectedNodes)) {
    throw new SurfaceChangedError('compaction: the selected span was rewritten during summarization')
  }
}

async function summarizeCompaction(dependencies, prepared, agent, compactionId, sourceCommandId, assertStable, signal) {
  let current = prepared
  let summaryResult
  for (; ;) {
    signal?.throwIfAborted()
    try {
      summaryResult = await dependencies.summarize(current.input, agent, signal)
      break
    } catch (error) {
      if (signal?.aborted === true) throw error
      assertStable(dependencies, agent.session, current)
      if (!dependencies.recover(error, agent, current.shadowedSeqs, signal)) throw error
      current = prepareCompaction(dependencies, agent.session, validateSurfaceRegion(agent.session, current.start, current.end, dependencies.platform))
    }
  }
  const checkpointMessage = dependencies.platform.createUserMessage({
    content: frameSummary(summaryResult.summary),
    source: dependencies.platform.compactCheckpointSource(compactionId, sourceCommandId),
  })
  const framedSummaryTokenCount = dependencies.meter.estimateMessage(checkpointMessage)
  if (framedSummaryTokenCount >= current.shadowedRouteTokenCount) {
    throw new Error(`summary is not smaller than the shadowed content (${framedSummaryTokenCount} estimated framed tokens >= ${current.shadowedRouteTokenCount})`)
  }
  return { ...current, ...summaryResult, checkpointMessage }
}

/** Append the summary record and the replacement body without yielding. */
function commitCompactionBody(session, startEvent, summarized) {
  const { start, end, shadowedSeqs, shadowedTokenCount, summary, provider, model, maxTokens, usage, checkpointMessage } = summarized
  const callRecord = summarized.llmStreamCall === true
    ? { rawOutput: summarized.rawOutput, llmStreamCall: true }
    : summarized.rawOutput === undefined ? {} : { rawOutput: summarized.rawOutput }
  const summaryEvent = session.append('compaction/summary', {
    compactionId: startEvent.data.compactionId,
    ...startEvent.data.sourceCommandId === undefined ? {} : { sourceCommandId: startEvent.data.sourceCommandId },
    summary,
    ...callRecord,
    shadowedRange: { start, end },
    shadowedSeqs: [...shadowedSeqs],
    shadowedTokenCount,
    provider,
    model,
    ...maxTokens === undefined ? {} : { maxTokens },
    ...usage === undefined ? {} : { usage },
  })
  const checkpointEvent = session.append('user/message', checkpointMessage, {
    surfaceOp: { op: 'replace', startSeq: start, endSeq: end },
    sourceEventSeqs: [startEvent.seq, summaryEvent.seq, ...shadowedSeqs],
  })
  return {
    compactionId: startEvent.data.compactionId,
    ...startEvent.data.sourceCommandId === undefined ? {} : { sourceCommandId: startEvent.data.sourceCommandId },
    startSeq: startEvent.seq,
    summarySeq: summaryEvent.seq,
    summary,
    shadowedRange: { start, end },
    shadowedSeqs: [...shadowedSeqs],
    shadowedTokenCount,
    checkpointSeq: checkpointEvent.seq,
  }
}

function throwManualFailure(failure, platform) {
  if (failure.stage === 'commit') {
    throw new platform.ManualCompactionError('commit', 'manual compaction did not commit cleanly', { cause: failure.error })
  }
  if (failure.error instanceof SurfaceChangedError) {
    throw new platform.ManualCompactionError('changed', 'the compacted history changed during manual compaction', { cause: failure.error })
  }
  throw new platform.ManualCompactionError('summary', 'manual compaction could not produce a smaller summary', { cause: failure.error })
}

/**
 * Run the single compaction transaction over one selected positional span.
 * @param dependencies { platform, meter, summarize(input, agent, signal), recover(error, agent, seqs, signal) }
 * @param options.owner 'current-turn' derives a numbered owner (needs an open turn); null writes a standalone bracket (needs none)
 * @param options.stability 'whole-surface' | 'selected-span'
 * @param options.flush optional durability checkpoint after a closed bracket
 * @param options.sourceCommandId manual command that initiated the transaction
 */
export async function compactSurfaceRegion(dependencies, session, start, end, agent, options, signal) {
  if (options.owner === null) signal?.throwIfAborted()
  const { platform } = dependencies
  if (platform === undefined) throw new Error('compactSurfaceRegion: dependencies.platform (DSH compaction platform) is required')
  const selection = validateSurfaceRegion(session, start, end, platform)
  const entryState = inspectCompactionEntryState(session)
  assertCompactionInactive(entryState, 'compaction', platform)

  let owner
  if (options.owner === null) {
    if (entryState.openTurn !== null) {
      throw new platform.ManualCompactionError('busy', 'manual compaction: the session already has an open turn')
    }
    owner = null
  } else {
    if (entryState.openTurn === null) {
      throw new Error('compactRegion: no open turn — automatic compaction events must be enclosed in a turn')
    }
    owner = entryState.openTurn
  }

  const compactionId = randomUUID()
  const lifecycle = {
    compactionId,
    ...options.sourceCommandId === undefined ? {} : { sourceCommandId: options.sourceCommandId },
    turn: owner,
  }
  const startEvent = session.append('compaction/start', lifecycle)
  const assertStable = options.stability === 'whole-surface' ? assertWholeSurfaceUnchanged : assertSelectedSpanStable
  let failure
  let flushFailure
  let result
  let closed = false
  let closing = false
  let stage = 'summary'

  try {
    const prepared = prepareCompaction(dependencies, session, selection)
    const summarized = await summarizeCompaction(dependencies, prepared, agent, compactionId, options.sourceCommandId, assertStable, signal)
    if (options.owner === null) signal?.throwIfAborted()
    assertStable(dependencies, session, summarized)
    stage = 'commit'
    const pending = commitCompactionBody(session, startEvent, summarized)
    closing = true
    const endEvent = session.append('compaction/end', lifecycle)
    closed = true
    result = { ...pending, endSeq: endEvent.seq }
  } catch (error) {
    failure = { error, stage: closing ? 'commit' : stage }
    if (!closing) {
      closing = true
      try {
        session.append('compaction/end', { ...lifecycle, error: platform.errorChain(error) })
        closed = true
      } catch (closeError) {
        failure = { error: closeError, stage: 'commit' }
      }
    }
  }

  if (closed && options.flush !== undefined) {
    try {
      await options.flush()
    } catch (error) {
      flushFailure = error
    }
  }

  if (options.owner === null) signal?.throwIfAborted()
  if (failure !== undefined) {
    if (options.owner === null) throwManualFailure(failure, platform)
    throw failure.error
  }
  if (flushFailure !== undefined) {
    throw new platform.ManualCompactionError('persistence', 'manual compaction durability checkpoint failed', { cause: flushFailure })
  }
  if (result === undefined) throw new Error('compaction committed without a result')
  return result
}
