/**
 * Fold one unit: run the transaction, then record what happened.
 *
 * Shared by the engine (engine-written summaries) and the host-side `compress`
 * tool (model-written summaries). The record is the only place a task's fold
 * state comes from.
 */
import { appendEvent } from 'dsh-taskline-core/records'
import { estimateTokens } from 'dsh-taskline-core/recall'

import { summaryText } from '../transaction/frame.js'
import { dshPlatform } from '../transaction/platform.js'
import { compactSurfaceRegion } from '../transaction/region.js'

/** A summarizer that returns text the model already wrote, with the conversation's route for provenance. */
export function modelSummaryResult(text, session) {
    const target = typeof session.requestHeader === 'function' ? session.requestHeader()?.config : undefined
    return {
        summary: [{ type: 'text', text }],
        provider: target?.provider ?? 'unknown',
        model: target?.model ?? 'unknown',
    }
}

/**
 * Fold one unit, or a batch of units with a single transaction and a single
 * single summary call. A batch keeps unit attribution (every unit is recorded
 * and credited to its task) while turning N serial summarizer round trips into
 * one. The units need not be adjacent: the span from the first to the last
 * covers them, and everything between two foldable units is unprotected
 * history the planner already offered (small nodes, old checkpoints).
 * @param deps { meter, summarize, recover } transaction dependencies
 * @param units one unit or an array of units, oldest first (fromSeq/toSeq are current surface seqs)
 * @param options.owner 'current-turn' | null; stability; sourceCommandId; flush; signal
 * @param meta by 'model' | 'engine'; trigger; summary (model-written text, one unit only)
 */
export async function foldUnit(deps, session, agent, units, options, meta) {
    const batch = Array.isArray(units) ? units : [units]
    const unit = batch[0]
    const last = batch[batch.length - 1]
    const summarize = typeof meta.summary === 'string'
        ? async () => modelSummaryResult(meta.summary, session)
        : deps.summarize
    const result = await compactSurfaceRegion(
        { platform: dshPlatform, ...deps, summarize },
        session,
        unit.fromSeq,
        last.toSeq,
        agent,
        {
            owner: Object.prototype.hasOwnProperty.call(options, 'owner') ? options.owner : 'current-turn',
            stability: options.stability ?? (typeof meta.summary === 'string' ? 'selected-span' : 'whole-surface'),
            ...options.sourceCommandId === undefined ? {} : { sourceCommandId: options.sourceCommandId },
            ...options.flush === undefined ? {} : { flush: options.flush },
        },
        options.signal,
    )
    const text = summaryText(result.summary)
    const unitRecord = (entry) => ({
        id: entry.id,
        kind: entry.kind,
        ...(entry.taskId === null || entry.taskId === undefined ? {} : { taskId: entry.taskId }),
        ...(typeof entry.title === 'string' ? { title: entry.title } : {}),
        fromSeq: entry.fromSeq,
        toSeq: entry.toSeq,
    })
    appendEvent(session, {
        op: 'fold',
        atSeq: session.seq,
        by: meta.by,
        unit: unitRecord(unit),
        ...(batch.length > 1 ? { units: batch.map(unitRecord) } : {}),
        tokens: result.shadowedTokenCount,
        afterTokens: estimateTokens(text),
        summary: text,
        compactionId: result.compactionId,
        ...(meta.trigger === undefined ? {} : { trigger: meta.trigger }),
    })
    return { result, text }
}
