/**
 * Model-facing fold tools: `compress` (model writes the summaries) and `recall`
 * (append original text back). Both run on the host side; the unit plan comes
 * from the core service so they agree with the engine.
 */
import { estimateTokens, selectSnippets, spanMessages, spanPositions, surfaceText } from 'dsh-taskline-core/recall'
import { checkpointTextOf, RETIRED_PATTERN, retireRow, rewriteRow } from './blockops.js'
import { pagePassages } from './recall-page.js'
import { appendRelease, readUndoneFolds } from 'dsh-taskline-core/records'
import { searchUnits } from 'dsh-taskline-core/recall'
import { readSettings } from 'dsh-taskline-core/settings'
import { pressureLines, unitIndex } from 'dsh-taskline-core/units'
import { checkCompress } from './compress-check.js'

import { fill, texts } from 'dsh-taskline-core/i18n'
import { foldUnit } from '../fold/unit.js'
import { dshPlatform } from '../transaction/platform.js'
import { groupRuns } from '../policy/decide.js'
import { readPressure } from '../policy/pressure.js'
import { releaseSummaries } from './release.js'
const outputFor = (schema) => ({ schema, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] })
/** Model turns of credit a shown nudge carries (bili's requireNudge window). */
const NUDGE_CREDIT_TURNS = 20

import { recordOf, unitOf } from './units.js'


/** Does the fold's replaced range reach beyond the unit's own nodes? Compared by surface position: the seqs of a range need not ascend. */
function reachesBeyond(session, record) {
  if (record.span === undefined) return false
  const own = spanPositions(session, record.fromSeq, record.toSeq)
  const whole = spanPositions(session, record.span.fromSeq, record.span.toSeq)
  if (own === null || whole === null) return record.span.fromSeq < record.fromSeq || record.span.toSeq > record.toSeq
  return whole.start < own.start || whole.end > own.end
}

/**
 * @param deps.ctx() host context (for the context window behind the step)
 * @param deps.taskline() core service ({ treeOf, planOf, appendEvent }) or undefined
 * @param deps.meter() token meter
 * @param deps.recover(error, agent, seqs, signal) summary-error waterfall
 */
export function createFoldTools(deps) {
  const core = () => {
    const service = deps.taskline()
    if (service === undefined || service === null) throw new Error('taskline: core service unavailable')
    return service
  }
  const available = (session) => {
    const service = core()
    const tree = service.treeOf(session)
    const plan = service.planOf(session, tree)
    // The calibration factor the list prices nodes by (core units/pricing.js): a
    // summary is sized with it too, so both sides are in one yardstick.
    const measured = typeof service.measureOf === 'function' ? service.measureOf(session) : undefined
    const factor = Number(measured?.calibration?.factor) > 0 ? measured.calibration.factor : 1
    return { service, tree, plan, index: unitIndex(plan), factor }
  }
  const depsFor = (agent) => ({
    meter: deps.meter(),
    platform: dshPlatform,
    summarize: (input, owner, signal, labels) => deps.summarize(input, owner, signal, labels),
    recover: (error, owner, seqs, signal) => deps.recover(error, owner, seqs, signal),
    record: (session, event) => core().appendEvent(session, event),
  })

  const compress = {
    name: 'compress',
    description:
      // Fixed at registration; the host re-registers when the UI language changes.
      `${texts().tools.compress}${texts().summarySpec.long}`,
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        units: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              unitId: { type: 'string' },
              summary: { type: 'string' },
              // An open task's head: the model may pick where the head ends. The
              // seq must close a tool pair inside the head's span; omitted, the
              // plan's own boundary (the last one before the recent zone) is used.
              endSeq: { type: 'number' },
              // Fold the unit with NO summary, or with a one-line note: for tiny
              // units (a few sentences of gap, a couple of calls) the model may
              // judge them not worth a full summary.
              discard: { type: 'boolean' },
            },
            // `summary` is required EXCEPT with discard (a discarded unit folds
            // with no summary, or a one-line note). A normal fold without a
            // summary has nothing to stand in for the range; the release step
            // replaces a written summary with a marker sentence, never with an
            // empty field.
            required: ['unitId'],
          },
        },
        // Defer folding: a one-line reason. Answers the outstanding nudge without
        // folding; the nudge re-fires when its conditions are met again.
        defer: { type: 'string' },
      },
      required: ['units'],
    },
    output: outputFor({ type: 'object' }),
    async execute(args, exec) {
      if (exec.agent === undefined) throw new Error('taskline: no agent for compress')
      const session = exec.agent.session
      // Defer: answer the outstanding nudge without folding. The record marks the
      // nudge handled (nudge/state.js), and the normal rules re-arm from here —
      // the nudge re-fires when a band is entered or the mass grows again.
      if (typeof args?.defer === 'string' && args.defer.trim() !== '') {
        core().appendEvent(session, { op: 'nudge-defer', atSeq: session.seq, reason: args.defer.trim() })
        return { deferred: true, reason: args.defer.trim() }
      }
      const opening = available(session)
      const { index } = opening
      // `requireNudge`: only a recent nudge may be answered with compress
      // (bili's compress.requireNudge). Folds never consume the credit: the
      // window counts model turns since the last shown nudge.
      if (readSettings().compress?.requireNudge === true) {
        const nudges = opening.tree?.nudges ?? []
        const lastNudge = nudges.length === 0 ? null : nudges[nudges.length - 1].atSeq
        if (lastNudge === null) throw new Error(texts().tools.requireNudgeNone)
        let modelTurns = 0
        for (const event of session.snapshotEvents?.() ?? []) {
          if (event?.seq <= lastNudge) continue
          if (event?.type === 'assistant/message') modelTurns += 1
        }
        if (modelTurns > NUDGE_CREDIT_TURNS) throw new Error(fill(texts().tools.requireNudge, { turns: NUDGE_CREDIT_TURNS }))
      }
      const requested = Array.isArray(args.units) ? args.units : []
      if (requested.length === 0) throw new Error('taskline compress: units must name at least one foldable unit (see task_read)')
      // What the call has to satisfy before anything folds: host/compress-check.js.
      let contextWindow
      try {
        contextWindow = (await readPressure(deps.ctx(), exec.agent))?.usableWindow
      } catch {
        contextWindow = undefined
      }
      const lines = pressureLines({ contextWindow, settings: readSettings() })
      const { accepted, rejected } = checkCompress({
        requested,
        index,
        lines,
        // The price is CHARS (billion-context minCompressRangeChars): the span's
        // text length, the way the provider sees content.
        priceOf: (unit) => surfaceText(session, unit.fromSeq, unit.toSeq).length,
      })
      // A head unit may take a model-chosen end (task-driven compaction §3): trim
      // the planned span to it. The seq must sit inside the head and close a tool
      // pair, or the unit folds at the plan's own boundary instead.
      const ends = new Map(requested.map((entry) => [String(entry?.unitId), Number(entry?.endSeq)]).filter(([id, end]) => Number.isFinite(end)))
      for (const item of accepted) {
        const end = ends.get(item.unit.id)
        if (end === undefined || item.unit.head !== true) continue
        const nodes = session.surface.nodes
        const fromPos = nodes.indexOf(item.unit.fromSeq)
        const toPos = nodes.indexOf(end)
        const balanced = depsFor(exec.agent).platform.toolPairingBalancedAfter(session, end)
        if (fromPos === -1 || toPos < fromPos || toPos > nodes.indexOf(item.unit.toSeq) || !balanced) continue
        item.unit = { ...item.unit, toSeq: end, toPos }
      }
      // Per-unit: a unit the checks turned away is reported by itself and the
      // units that passed go on to fold (ADR 0021) — one large task never keeps
      // the rest of the call from folding.
      if (accepted.length === 0) return { folded: [], skipped: [], rejected }
      const folded = []
      const skipped = []
      // Units that lie next to each other on the surface fold in ONE transaction:
      // each replacement rewrites the prefix and re-bills the unchanged tail after
      // it, so folding them one by one would cost one tail re-bill per unit. The
      // summaries stay attributed — the checkpoint carries each under its unit
      // label. A run stops where a unit the plan offers was NOT named (replacing it
      // without a summary would lose it) or where a checkpoint no unit covers lies in
      // the way. With `fold.engineFillsGaps` on, an unnamed unit in the way joins the
      // run and the engine writes its section; the return says which ones.
      const fillGaps = readSettings().fold?.engineFillsGaps === true
      const written = new Map(accepted.map(({ unit, summary }) => [unit.id, summary]))
      // Discarded units fold with no summary (or their one-line note): named in
      // meta.discards so fold/unit.js skips engine summarization for them and
      // records them as discarded.
      const discards = accepted.filter((item) => item.discard === true).map((item) => item.unit.id)
      const engineFolded = []
      // Summaries of this call that now stand as checkpoints and were released from it.
      let released = 0
      // Runs are formed once, from the plan the call started with: every named
      // unit was foldable then, and the model wrote its summary. Folding a run
      // moves the surface, so later runs re-read the plan only for their current
      // spans — a unit that has meanwhile fallen into the protected window (the
      // compress call itself sits in the open turn) still folds, by the spans
      // the start plan recorded for it.
      const runs = groupRuns(
        accepted.map(({ unit }) => opening.index.get(unit.id) ?? unit),
        [...opening.plan.units, ...opening.plan.refoldGroups],
        { fillGaps, obstacles: opening.plan.checkpoints ?? [] },
      )
      for (const run of runs) {
        // Fresh spans for the units still offered; the start span for one the
        // new plan no longer lists (it only moved behind the open turn).
        const { index } = available(session)
        const batch = run.units.map((unit) => index.get(unit.id) ?? unit)
        const summaries = {}
        for (const current of batch) summaries[current.id] = written.get(current.id)
        const discardsInBatch = new Set(discards)
        try {
          const { units, excluded } = await foldUnit(depsFor(exec.agent), session, exec.agent, batch, {}, { summaries, discards: [...discardsInBatch] })
          // One checkpoint for the run: the sizes returned are the ones the record
          // holds per unit — what the fold page shows — not a share of the whole.
          // A unit the fold left out (review #66) is not among them: it did not fold.
          for (const current of batch) {
            const recorded = units.find((unit) => unit.id === current.id)
            if (recorded === undefined) continue
            const discarded = discardsInBatch.has(current.id)
            const by = discarded || written.has(current.id) ? 'model' : 'engine'
            folded.push({ unitId: current.id, title: current.title, fromSeq: recorded.fromSeq, toSeq: recorded.toSeq, tokens: recorded.tokens, afterTokens: recorded.afterTokens, ratio: recorded.tokens > 0 ? Number((recorded.afterTokens / recorded.tokens).toFixed(3)) : null, by, ...(discarded ? { discarded: true } : {}) })
            if (by === 'engine') engineFolded.push({ unitId: current.id, title: current.title, tokens: recorded.tokens })
          }
          // A unit the engine wrote for (engineFillsGaps) whose section is not
          // smaller than its text stayed out of the fold and the run split around
          // it: it is where it was, still foldable.
          for (const entry of excluded ?? []) skipped.push({ unitId: entry.unitId, reason: `the engine's summary is not smaller than the unit (${entry.summaryTokens} tokens for ${entry.tokens}): it stays as it is` })
          // The summaries the model wrote for the units that folded now stand as
          // checkpoints: they are released from this call, so each exists once (ADR 0008).
          released += releaseSummaries(session, exec.callId, units.filter((unit) => written.has(unit.id)).map((unit) => unit.id), appendRelease)
        } catch (error) {
          if (exec.signal?.aborted === true) throw error
          // The run as a whole failed (an unbalanced boundary, a checkpoint in
          // the way): the model gets the reason and the units stay foldable. They are not
          // retried one by one here — that would cost one tail re-bill each.
          for (const current of batch) skipped.push({ unitId: current.id, reason: String(error?.message ?? error) })
        }
      }
      // Units the engine summarized because `fold.engineFillsGaps` let them ride
      // along: they are folded too, and their summaries are the engine's.
      // `postComPressTail` (billion-context #7318/#6522): recommend continuing with the
      // remaining foldable units — at most once per nudge cycle, so the receipt never
      // drives the model to fold without end. Only the first fold after the newest
      // nudge carries it (the pre-call tree decides).
      const tail = (() => {
        if (readSettings().compress?.postComPressTail !== true) return null
        if (folded.length === 0) return null
        const nudges = opening.tree?.nudges ?? []
        const foldsBefore = opening.tree?.folds ?? []
        const lastNudge = nudges.length > 0 ? nudges[nudges.length - 1].atSeq : 0
        const lastFold = foldsBefore.length > 0 ? foldsBefore[foldsBefore.length - 1].atSeq : 0
        if (lastNudge === 0 || lastFold >= lastNudge) return null
        const done = new Set(folded.map((entry) => entry.unitId))
        const remaining = opening.plan.units.filter((unit) => !done.has(unit.id))
        if (remaining.length === 0) return null
        return fill(texts().tools.compressTail, { count: remaining.length, tokens: remaining.reduce((total, unit) => total + (unit.tokens ?? 0), 0), ids: remaining.slice(0, 8).map((unit) => unit.id).join(', ') })
      })()
      return { folded, skipped, ...(engineFolded.length === 0 ? {} : { engineFolded }), ...(rejected.length === 0 ? {} : { rejected }), ...(released === 0 ? {} : { summariesReleased: released, note: fill(texts().tools.summariesInCheckpoint, { count: released }) }), ...(tail === null ? {} : { uncovered: tail }) }
    },
  }

  const recall = {
    name: 'recall',
    description:
      texts().tools.recall,
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        unitId: { type: 'string' },
        query: { type: 'string' },
        offset: { type: 'number' },
      },
    },
    output: outputFor({ type: 'object' }),
    async execute(args, exec) {
      if (exec.agent === undefined) throw new Error('taskline: no agent for recall')
      const session = exec.agent.session
      const { service, tree } = available(session)
      const query = typeof args.query === 'string' && args.query.trim().length > 0 ? args.query.trim() : null
      // A fold whose summary a rewind removed is out of the tree, but its
      // original text is still in the log: recall still serves it.
      const undone = readUndoneFolds(session).map(recordOf)
      if (args.unitId === undefined || args.unitId === null || args.unitId === '') {
        // No unit yet: search every folded unit and answer with the unitIds and
        // passages. The passages come back only when the model recalls one of them.
        if (query === null) throw new Error('taskline recall: pass unitId, or a query to search every folded unit')
        const offset = Number.isSafeInteger(args.offset) && args.offset > 0 ? args.offset : 0
        // Results the engine cut in place (`pruned-<seq>`) or stored on arrival
        // (`ccr-<seq>`) are units of their own.
        const pruned = tree.prunes.map((entry) => ({ unitId: `pruned-${entry.seq}`, kind: 'tool-result', title: `${texts().recall.prunedTitle}${entry.tool === null ? '' : ` (${entry.tool})`}`, fromSeq: entry.seq, toSeq: entry.seq }))
        const stored = tree.ccrs.map((entry) => ({ unitId: `ccr-${entry.seq}`, kind: 'tool-result', title: `${texts().recall.ccrTitle}${entry.tool === null ? '' : ` (${entry.tool})`}`, fromSeq: entry.seq, toSeq: entry.seq }))
        return { query, ...searchUnits([...tree.folds, ...undone, ...pruned, ...stored], session, query, { offset }) }
      }
      const unitId = String(args.unitId)
      const pruned = /^pruned-(\d+)$/.exec(unitId)
      const ccr = /^ccr-(\d+)$/.exec(unitId)
      const record = pruned === null && ccr === null ? (unitOf(tree.folds, unitId) ?? unitOf(undone, unitId)) : null
      if (pruned === null && ccr === null && record === undefined) throw new Error(`taskline recall: unknown or unfolded unit ${unitId}`)
      const storedSeq = pruned !== null ? Number(pruned[1]) : ccr !== null ? Number(ccr[1]) : null
      if (pruned !== null && !tree.prunes.some((entry) => entry.seq === storedSeq)) throw new Error(`taskline recall: unknown pruned result ${unitId}`)
      if (ccr !== null && !tree.ccrs.some((entry) => entry.seq === storedSeq)) throw new Error(`taskline recall: unknown stored result ${unitId}`)
      // A pruned or stored result is one node; its original is still in the log.
      let messages = spanMessages(session, record?.fromSeq ?? storedSeq, record?.toSeq ?? storedSeq)
      let picked = messages
      let widened = false
      if (query !== null) {
        picked = selectSnippets(messages, query)
        // Nothing in the unit's own span answers: widen to the whole range the fold
        // replaced, which also holds the nodes between the units of a batch.
        if (picked.length === 0 && record !== null && reachesBeyond(session, record)) {
          messages = spanMessages(session, record.span.fromSeq, record.span.toSeq)
          picked = selectSnippets(messages, query)
          widened = picked.length > 0
        }
        if (picked.length === 0) throw new Error(`taskline recall: nothing in ${unitId} matches "${query}"`)
      }
      // Whole-unit recall comes in pages of recall.maxTokens: `offset` names the
      // token position to continue from, `nextOffset` where the next page starts.
      const limit = readSettings().recall.maxTokens
      const offset = query === null && Number.isSafeInteger(args.offset) && args.offset > 0 ? args.offset : 0
      const whole = query === null ? pagePassages(picked, offset, limit) : null
      const shown = whole === null ? picked : whole.page
      const body = shown.map((message) => `[seq ${message.seq} · ${message.role}]\n${message.text}`).join('\n\n')
      // The passages come back as this call's result: the harness places a tool
      // result behind its call by construction, where a message appended here
      // landed between the call and its result (ADR 0003).
      service.appendEvent(session, { op: 'recall', atSeq: session.seq, unitId, ...(query === null ? {} : { query }), chars: body.length })
      return {
        unitId,
        passages: shown.map(({ seq, role, text }) => ({ seq, role, text })),
        chars: body.length,
        ...(offset > 0 ? { offset } : {}),
        ...(whole !== null && whole.nextOffset !== null ? { nextOffset: whole.nextOffset } : {}),
        ...(widened ? { widenedTo: 'the whole replaced range of this fold' } : {}),
      }
    },
  }


  const retrieve = {
    name: 'taskline_retrieve',
    description: texts().tools.retrieve,
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        unitId: { type: 'string' },
        offset: { type: 'number' },
      },
      required: ['unitId'],
    },
    output: outputFor({ type: 'object' }),
    async execute(args, exec) {
      return recall.execute({ unitId: args.unitId, ...(Number.isSafeInteger(args.offset) && args.offset > 0 ? { offset: args.offset } : {}) }, exec)
    },
  }


  // Block operations (bili's acp_retire / acp_rewrite), gated by `compress.blockOps`.
  const blockTarget = (tree, unitId) => {
    const record = unitOf(tree.folds, unitId)
    if (record === undefined) throw new Error(`taskline: unknown or unfolded unit ${unitId}`)
    return record
  }
  const blockRow = (session, record) => {
    const seq = record.atSeq
    if (!session.surface.nodes.includes(seq)) throw new Error(`taskline: the checkpoint of ${record.unitId} is not on the surface`)
    return session.eventAt(seq)
  }
  const replaceRow = (session, seq, event, text) => session.append('user/message', {
    id: crypto.randomUUID(),
    role: 'user',
    content: [{ type: 'text', text }],
    source: { ...event.data?.source },
  }, { surfaceOp: { op: 'replace', startSeq: seq, endSeq: seq }, sourceEventSeqs: [seq] })

  const retire = {
    name: 'taskline_retire',
    description: texts().tools.retire,
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: { unitId: { type: 'string' } },
      required: ['unitId'],
    },
    output: outputFor({ type: 'object' }),
    async execute(args, exec) {
      if (exec.agent === undefined) throw new Error('taskline: no agent for taskline_retire')
      if (readSettings().compress?.blockOps !== true) throw new Error(texts().tools.blockOpsOff)
      const session = exec.agent.session
      const { tree } = available(session)
      const record = blockTarget(tree, String(args.unitId ?? ''))
      const seq = record.atSeq
      const event = blockRow(session, record)
      if (RETIRED_PATTERN.test(checkpointTextOf(event))) return { unitId: record.unitId, retired: true, note: 'already retired' }
      replaceRow(session, seq, event, retireRow(record.unitId))
      return { unitId: record.unitId, retired: true }
    },
  }

  const rewrite = {
    name: 'taskline_rewrite',
    description: texts().tools.rewrite,
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: { unitId: { type: 'string' }, summary: { type: 'string' } },
      required: ['unitId', 'summary'],
    },
    output: outputFor({ type: 'object' }),
    async execute(args, exec) {
      if (exec.agent === undefined) throw new Error('taskline: no agent for taskline_rewrite')
      if (readSettings().compress?.blockOps !== true) throw new Error(texts().tools.blockOpsOff)
      const session = exec.agent.session
      const settings = readSettings().compress ?? {}
      const min = Math.max(0, Math.round(settings.minSummaryLength ?? 50))
      const max = Math.max(min, Math.round(settings.maxSummaryLength ?? 20000))
      const summary = String(args.summary ?? '')
      if (summary.trim().length < min || summary.length > max) throw new Error(fill(texts().tools.compressSummaryLength, { length: summary.length, min, max }))
      const { tree } = available(session)
      const record = blockTarget(tree, String(args.unitId ?? ''))
      const seq = record.atSeq
      const event = blockRow(session, record)
      replaceRow(session, seq, event, rewriteRow(event, record, summary))
      // The new summary now stands as the checkpoint: it exists once (ADR 0008),
      // so it is released from this call's arguments like a compress summary.
      releaseSummaries(session, exec.callId, [record.unitId], appendRelease)
      return { unitId: record.unitId, rewritten: true, chars: summary.length }
    },
  }

  return [compress, recall, retrieve, retire, rewrite]
}
