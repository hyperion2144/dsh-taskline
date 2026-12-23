/**
 * Fold one unit or a batch: write the sections, run one transaction per run
 * of neighbouring units, then record what happened.
 *
 * Shared by the engine (engine-written summaries) and the host-side `compress`
 * tool (model-written summaries). The record is the only place a task's fold
 * state comes from.
 */
import { estimateTokens, surfaceText } from 'dsh-taskline-core/recall'
import { eventAt } from 'dsh-taskline-core/attribution'

import { summaryText } from '../transaction/frame.js'
import { buildSummarizationInput } from '../transaction/input.js'
import { sectionBody, sectionSize, splitSections } from './summarizer.js'
import { truncatedSection } from './truncate.js'
import { partitionRuns } from './runs.js'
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

/** No unit of a batch has a section smaller than its own text, so nothing folds. */
export class NotSmallerError extends Error {
    constructor(excluded) {
        super(`taskline fold: no unit of the batch has a summary smaller than its text (${excluded.map((unit) => unit.unitId).join(', ')})`)
        this.code = 'NOT_SMALLER'
    }
}


/** The engine's checkpoint for a span, written before any transaction, with the host's summary-error recovery. */
async function writeSections(deps, session, agent, shadowedSeqs, labels, signal) {
    for (; ;) {
        signal?.throwIfAborted()
        try {
            return await deps.summarize(buildSummarizationInput(session, shadowedSeqs), agent, signal, labels)
        } catch (error) {
            if (signal?.aborted === true) throw error
            if (!deps.recover(error, agent, shadowedSeqs, signal)) throw error
        }
    }
}
/** The token meter's measurement of the surface — calibrated node prices and their factor (core units/pricing.js) — or null when it cannot be measured. */
function priceNodes(deps, session) {
    try {
        const header = typeof session.requestHeader === 'function' ? session.requestHeader() : undefined
        return deps.meter.measure(session, header)
    } catch {
        return null
    }
}

/**
 * Fold a batch of units: every unit keeps its attribution (it is recorded and
 * credited to its task). The units need not be adjacent: the span from the first
 * to the last covers them, and everything between two foldable units is
 * unprotected history the planner already offered (small nodes).
 *
 * A unit whose ENGINE-WRITTEN section is not smaller than its own text does not
 * enter the fold: it stays where it is, still foldable, and a batch splits
 * around it. A section the model wrote folds as it is. Sections are therefore
 * written BEFORE the first transaction.
 *
 * One transaction per run is the point: every replacement rewrites the prefix
 * and re-bills the unchanged tail after it, so N units folded one by one cost
 * N tail re-bills where one run costs one.
 * @param deps { platform, meter, summarize(input, agent, signal, labels), recover, record } the transaction dependencies:
 *   `record(session, event)` writes the fold record into the session log
 * @param units one unit or an array of units, oldest first (fromSeq/toSeq are current surface seqs)
 * @param options.owner 'current-turn' | null; stability; sourceCommandId; flush; signal; end: where the replacement ends
 * @param options.force the forced fold (ADR 0009): a unit no summary made
 *        smaller is cut to its own first part instead of being left out
 * @param options.truncateOnly unit ids the engine already found it cannot make
 *        smaller: not written again, truncated at once
 * @param meta trigger; summaries: the model's text per unit id. A batch the model
 *        wrote only in part goes to the engine, and the model's sections stand in its place.
 * @returns { result, text, folded, units, excluded, truncated } — the last transaction's
 *   result and text, every folded unit, the units left out as not smaller, and
 *   the ids of the units that were truncated
 */
export async function foldUnit(deps, session, agent, units, options, meta) {
    const nodes = session.surface.nodes
    // The host's pieces come in — the compaction contract and the record channel — so this module loads without a host.
    if (deps.platform === undefined) throw new Error('taskline fold: deps.platform (the DSH compaction contract) is required')
    if (typeof deps.record !== 'function') throw new Error('taskline fold: deps.record is required: a fold without its record is content gone without a trace')
    const position = (entry, side) => {
        const direct = nodes.indexOf(side === 'from' ? entry.fromSeq : entry.toSeq)
        if (direct !== -1) return direct
        const known = side === 'from' ? entry.fromPos : entry.toPos
        return Number.isFinite(known) && nodes[known] === (side === 'from' ? entry.fromSeq : entry.toSeq) ? known : -1
    }
    // Surface order decides everything here: a unit's seqs need not ascend with
    // its positions (two checkpoints written in the other order), and the record
    // and the transaction both need the range in surface order.
    const batch = (Array.isArray(units) ? units : [units])
        .map((entry) => {
            const from = position(entry, 'from')
            const to = position(entry, 'to')
            // The seqs are captured now: the transaction replaces the span, and the
            // surface array is spliced under the record's feet afterwards.
            return { entry, from, to, fromSeq: from === -1 ? entry.fromSeq : nodes[from], toSeq: to === -1 ? entry.toSeq : nodes[to] }
        })
        .sort((left, right) => left.from - right.from)
    if (batch.some((item) => item.from === -1 || item.to === -1)) {
        throw new Error(`taskline fold: a unit of the batch is not on the surface (${batch.filter((item) => item.from === -1 || item.to === -1).map((item) => item.entry.id).join(', ')})`)
    }
    const first = batch[0]
    const last = batch[batch.length - 1]
    // The replacement may run from the first unit's start to where the caller
    // reached (the protected window's balanced end) or to the last unit's end.
    const end = Number.isFinite(options.end) ? options.end : last.entry.toSeq
    const endPos = nodes.indexOf(end)
    if (endPos === -1) throw new Error(`taskline fold: the span's end seq ${end} is not on the surface`)
    const lo = Math.min(first.from, endPos)
    const hi = Math.max(first.from, endPos)
    for (const item of batch) {
        if (item.from < lo || item.to > hi) throw new Error(`taskline fold: unit ${item.entry.id} reaches outside the span ${nodes[lo]}..${nodes[hi]}`)
    }
    const entries = batch.map((item) => item.entry)
    const written = typeof meta.summary === 'string' ? { [entries[0].id]: meta.summary } : (meta.summaries ?? {})
    // Units the model explicitly discarded: fold with NO summary (or their
    // one-line note). They never go to the engine summarizer, contribute no
    // section beyond their note, and the record marks them discarded.
    const discards = new Set(Array.isArray(meta.discards) ? meta.discards : [])
    const hasText = (entry) => typeof written[entry.id] === 'string' && written[entry.id].trim() !== ''
    // The original text of every unit of the batch: read now, while the unit's
    // nodes are still on the surface.
    const originals = new Map()
    for (const item of batch) {
        originals.set(item.entry.id, surfaceText(session, item.fromSeq, item.toSeq))
    }
    // The engine writes before any transaction: which units enter the fold is
    // decided from the sections, and a transaction replaces one continuous span.
    const priced = priceNodes(deps, session)
    // Both sides in one yardstick. The list prices a node by its text estimate
    // times the provider's calibration factor (core units/pricing.js); a section
    // goes through the same estimator, so it takes the same factor. Measured in
    // two estimators, a 1,012-token summary came back as not smaller than an
    // 881-token unit (review #75).
    const factor = Number(priced?.calibration?.factor) > 0 ? priced.calibration.factor : 1
    const asListed = (tokens) => Math.ceil(tokens * factor)
    // The route price of a unit's nodes, in the text-estimate yardstick the
    // truncation works in (its original, its heading and its cut are text
    // estimates): a truncated section is budgeted against it, since the
    // transaction compares the checkpoint with that price.
    const routeTokensOf = (item) => {
        if (priced === null) return undefined
        const route = priced.nodes.slice(item.from, item.to + 1).reduce((total, node) => total + (Number(node.tokens) || 0), 0)
        return Math.ceil(route / factor)
    }
    // Per unit, what the foldable list shows for the same unit, as the plan prices
    // its nodes (review #70): the record and the compress result quote this one,
    // so a unit reads the same before and after its fold. Captured now: the
    // records commit after the surface has moved.
    const listed = new Map(batch.map((item) => [item.entry.id, priced === null ? undefined : priced.nodes.slice(item.from, item.to + 1).reduce((total, node) => total + Math.max(Number(node.tokens) || 0, Number(node.heuristicTokens) || 0), 0)]))
    const listedTokensOf = (item) => listed.get(item.entry.id)
    const truncateOnly = options.truncateOnly ?? new Set()
    // A span the engine already found it cannot make smaller is not written
    // again: a forced fold truncates it straight away.
    const summarized = entries.filter((entry) => !hasText(entry) && !truncateOnly.has(entry.id) && !discards.has(entry.id))
    let engine = null
    if (summarized.length > 0) {
        try {
            engine = await writeSections(deps, session, agent, nodes.slice(lo, hi + 1), summarized.map((entry) => `${entry.id} ${entry.title ?? ''}`.trim()), options.signal)
        } catch (error) {
            // The forced fold must land: with no summary written, the units keep
            // their own first part instead. Any other fold reports the failure.
            if (options.force !== true || options.signal?.aborted === true) throw error
            console.error('[taskline] forced fold: no summary could be written, truncating instead:', error?.message ?? error)
        }
    }
    const engineSections = engine === null ? null : splitSections(summaryText(engine.summary), entries)
    // A unit whose engine-written section is not smaller than its own text does not
    // fold (review #66); both sides are priced the same way (review #67).
    const sections = new Map()
    const excluded = []
    for (const item of batch) {
        const entry = item.entry
            const original = originals.get(entry.id) ?? ''
            // A discarded unit folds with no section (or its one-line note): it is
            // the model's judgement that a summary is not worth writing for it.
            if (discards.has(entry.id)) {
                const note = typeof written[entry.id] === 'string' ? written[entry.id].trim() : ''
                sections.set(entry.id, { body: note, tokens: 0, sectionTokens: 0, originalTokens: estimateTokens(original), discarded: true })
                continue
            }
            let body = sectionBody(hasText(entry) ? written[entry.id] : engineSections?.get(entry.id) ?? '')
        let size = sectionSize(body, original)
        let truncated = false
        // The forced fold: what no summary made smaller (or is not written again)
        // is cut to the unit's own first part, which is always smaller.
        if (options.force === true && !hasText(entry) && !size.smaller) {
            const cut = truncatedSection(original, size.originalTokens, routeTokensOf(item), estimateTokens(`## ${entry.id} ${entry.title ?? ''}`))
            if (cut.fits) {
                body = cut.body
                size = sectionSize(body, original)
                truncated = true
            }
        }
        // The unit's price is the foldable list's, the same number the compress
        // result and the record quote (review #70); the section's is the list's
        // yardstick too.
        const reference = listedTokensOf(item) ?? asListed(size.originalTokens)
        const sectionTokens = asListed(size.tokens)
        // A summary the model wrote folds as it is: how long it runs is the
        // model's judgement (ADR 0006), never compared with the unit. The engine's
        // own section folds only when it is smaller than the unit: one that is
        // not would grow the context the fold is there to shrink.
        if (hasText(entry) || (sectionTokens > 0 && sectionTokens < reference)) sections.set(entry.id, { body, tokens: size.tokens, sectionTokens, originalTokens: size.originalTokens, truncated })
        else excluded.push({ unitId: entry.id, tokens: reference, summaryTokens: sectionTokens })
    }
    const { runs } = partitionRuns(batch, (item) => sections.has(item.entry.id), hi)
    if (runs.length === 0) throw new NotSmallerError(excluded)
    // Each run's end is fixed by seq now: the runs before it move the positions.
    for (const run of runs) run.endSeq = nodes[run.end]
    const owner = Object.prototype.hasOwnProperty.call(options, 'owner') ? options.owner : 'current-turn'
    const folded = []
    const recordedUnits = []
    let outcome = null
    let carried = false
    for (const run of runs) {
        // One record of the summary call per batch: the first run with an engine-written unit carries it.
        const carryCall = engine !== null && !carried && !run.items.every((item) => hasText(item.entry))
        if (carryCall) carried = true
        outcome = await commitRun({ deps, session, agent, run, sections, hasText, engine: carryCall ? engine : null, listed, factor, options: { ...options, owner }, meta })
        folded.push(...run.items.map((item) => item.entry.id))
        recordedUnits.push(...outcome.units)
    }
    // What the fold covered, for the caller's bookkeeping.
    return { result: outcome.result, text: outcome.text, folded, units: recordedUnits, excluded, truncated: recordedUnits.filter((unit) => unit.truncated === true).map((unit) => unit.id) }
}

/** One transaction for a run of units whose sections are written, then its record. */
async function commitRun({ deps, session, agent, run, sections, hasText, engine, listed, factor = 1, options, meta }) {
    const asListed = (tokens) => Math.ceil(tokens * factor)
    const items = run.items
    const entries = items.map((item) => item.entry)
    const first = items[0]
    // The tier this run's checkpoint carries (fold/unit.js → platform.checkpointSource):
    // a run of distill groups folds one tier above the summaries it covers; any
    // original unit in the run keeps tier 1.
    const tier = entries.every((entry) => entry.kind === 'summary-group')
        ? Math.min(3, Math.max(...entries.flatMap((entry) => entry.tiers ?? [1])) + 1)
        : 1
    // Positions are resolved by seq as the run commits: a run before it replaced
    // its span with one checkpoint, which moved every position behind it.
    const nodes = session.surface.nodes
    const positionOf = (seq) => {
        const at = nodes.indexOf(seq)
        if (at === -1) throw new Error(`taskline fold: seq ${seq} is not on the surface`)
        return at
    }
    const lo = positionOf(first.fromSeq)
    const hi = positionOf(run.endSeq)
    const startSeq = first.fromSeq
    const endSeq = run.endSeq
    // What the run's units cover inside the span, by position.
    const covered = new Set()
    for (const item of items) {
        const from = positionOf(item.fromSeq)
        const to = positionOf(item.toSeq)
        for (let index = from; index <= to; index += 1) covered.add(index)
    }
    // Nodes inside the span no unit covers: too small to be units (injected rows,
    // step markers, a few messages). They are replaced with the run, so the
    // record names them. A checkpoint no unit covers is not one of them: it is a
    // prior summary, and replacing it without a summary of its own would lose it.
    const loose = []
    for (let index = lo; index <= hi; index += 1) {
        if (covered.has(index)) continue
        const event = eventAt(session, nodes[index])
        if (event?.type === 'user/message' && event.data?.source?.kind === 'compact-checkpoint') {
            throw new Error(`taskline fold: the span ${startSeq}..${endSeq} crosses a checkpoint (seq ${nodes[index]}) that no unit of the batch covers`)
        }
        loose.push(nodes[index])
    }
    // A discarded unit whose note is empty contributes no section at all: the
    // checkpoint carries only the units that kept a summary (review: discard
    // mode). An all-discard run still writes one line naming them, so the
    // checkpoint is never an empty message.
    const discardedEmpty = (entry) => sections.get(entry.id)?.discarded === true && (sections.get(entry.id)?.body ?? '') === ''
    const body = entries
        .filter((entry) => !discardedEmpty(entry))
        .map((entry) => `## ${entry.id} ${entry.title ?? ''}\n\n${sections.get(entry.id).body}`)
        .join('\n\n')
    const bodyText = body === '' ? `已丢弃 ${entries.length} 个单元：${entries.map((entry) => entry.id).join(', ')}` : body
    const allModel = entries.every(hasText)
    // The text is written: the transaction only frames and commits it.
    // A batch with no model-written summary (all discarded, or only engine text) has
    // no engine result to carry provider/model: without them DSH refuses the
    // compaction/summary event as non-JSON-serializable. Stamp the route from the
    // session header for both cases.
    const summarize = async () => allModel || engine === null
        ? modelSummaryResult(bodyText, session)
        : { ...engine, summary: [{ type: 'text', text: bodyText }] }
    const result = await compactSurfaceRegion(
        { ...deps, summarize, tier },
        session,
        startSeq,
        endSeq,
        agent,
        {
            owner: options.owner,
            stability: options.stability ?? 'selected-span',
            ...options.sourceCommandId === undefined ? {} : { sourceCommandId: options.sourceCommandId },
            ...options.flush === undefined ? {} : { flush: options.flush },
        },
        options.signal,
    )
    const text = summaryText(result.summary)
    // The transaction committed: from here on the record must be written, whatever
    // the log's rules say about its shape.
    const split = splitSections(text, entries)
    const total = asListed(estimateTokens(text))
    const unitRecord = (item) => {
        const entry = item.entry
        const own = (split.get(entry.id) ?? '').trim()
        const written = sections.get(entry.id)
        const discarded = written.discarded === true
        return {
            id: entry.id,
            kind: entry.kind,
            ...(entry.taskId === null || entry.taskId === undefined ? {} : { taskId: entry.taskId }),
            ...(typeof entry.title === 'string' ? { title: entry.title } : {}),
            // The unit's own ends in surface order: its seqs need not ascend.
            fromSeq: item.fromSeq,
            toSeq: item.toSeq,
            // Both sides in the list's yardstick (reviews #70 and #75): the unit's
            // nodes as the foldable list prices them, the summary behind it through
            // the same estimator and factor.
            tokens: listed.get(entry.id) ?? asListed(written.originalTokens),
            afterTokens: own === '' ? (written.sectionTokens ?? asListed(written.tokens)) : asListed(estimateTokens(own)),
            by: discarded || hasText(entry) ? 'model' : 'engine',
            ...(own === '' ? {} : { summary: own }),
            ...(written.truncated === true ? { truncated: true } : {}),
            ...(discarded ? { discarded: true } : {}),
        }
    }
    const recordedUnits = items.map(unitRecord)
    const record = {
        ...{ op: 'fold' },
        atSeq: session.seq,
        by: allModel ? 'model' : 'engine',
        unit: recordedUnits[0],
        ...(entries.length > 1 ? { units: recordedUnits } : {}),
        tokens: result.shadowedTokenCount,
        span: { fromSeq: startSeq, toSeq: endSeq },
        ...(loose.length > 0 ? { loose } : {}),
        afterTokens: total,
        summary: text,
        compactionId: result.compactionId,
        ...(meta.trigger === undefined ? {} : { trigger: meta.trigger }),
        ...(tier === undefined ? {} : { tier }),
    }
    try {
        deps.record(session, record)
    } catch (error) {
        // A committed fold without a record is content gone without a trace: fall
        // back to the smallest record the rules accept and say so loudly.
        console.error('[taskline] fold record rejected, writing a minimal one:', error?.message ?? error)
        deps.record(session, {
            ...{ op: 'fold' },
            atSeq: session.seq,
            by: record.by,
            unit: { id: first.entry.id, kind: first.entry.kind, fromSeq: first.fromSeq, toSeq: first.toSeq },
            tokens: record.tokens,
            afterTokens: total,
            summary: text,
            compactionId: result.compactionId,
        })
    }
    return { result, text, units: recordedUnits }
}
