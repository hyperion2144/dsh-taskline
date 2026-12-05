/**
 * Model-facing fold tools: `compress` (model writes the summaries) and `recall`
 * (append original text back). Both run on the host side; the unit plan comes
 * from the core service so they agree with the engine.
 */
import { estimateTokens, selectSnippets, spanMessages } from 'dsh-taskline-core/recall'
import { readUndoneFolds } from 'dsh-taskline-core/records'
import { searchUnits } from 'dsh-taskline-core/recall'
import { isThin, targetText, THIN_RATIO } from 'dsh-taskline-core/summary'
import { readSettings } from 'dsh-taskline-core/settings'

import { fill, texts } from 'dsh-taskline-core/i18n'
import { foldUnit } from '../fold/unit.js'

const outputFor = (schema) => ({ schema, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] })

export const MIN_SUMMARY_CHARS = 50

/** A fold record as recall needs it: its own id and span, or a unit inside a batch by that unit's id and span. */
function unitOf(records, unitId) {
  for (const record of records) {
    if (record.unitId === unitId) return record
    const inner = (record.units ?? []).find((unit) => unit.id === unitId)
    if (inner !== undefined) return { ...record, unitId: inner.id, kind: inner.kind, title: inner.title ?? record.title, fromSeq: inner.fromSeq, toSeq: inner.toSeq }
  }
  return undefined
}

/** A raw fold event as a record (folds a rewind made void are not in the tree). */
const recordOf = (fold) => ({ unitId: fold.unit.id, kind: fold.unit.kind, title: fold.unit.title ?? '', fromSeq: fold.unit.fromSeq, toSeq: fold.unit.toSeq, units: fold.units ?? [fold.unit] })
/**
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
    return { service, tree, index: new Map([...plan.units, ...plan.refoldGroups].map((unit) => [unit.id, unit])) }
  }
  const depsFor = (agent) => ({
    meter: deps.meter(),
    summarize: async () => {
      throw new Error('taskline compress: the model must supply the summary')
    },
    recover: (error, owner, seqs, signal) => deps.recover(error, owner, seqs, signal),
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
            },
            required: ['unitId', 'summary'],
          },
        },
      },
      required: ['units'],
    },
    output: outputFor({ type: 'object' }),
    async execute(args, exec) {
      if (exec.agent === undefined) throw new Error('taskline: no agent for compress')
      const session = exec.agent.session
      const { index } = available(session)
      const requested = Array.isArray(args.units) ? args.units : []
      if (requested.length === 0) throw new Error('taskline compress: units must name at least one foldable unit (see task_read)')
      // One bad summary must not cost the whole batch: the units that pass fold,
      // the rest come back in `rejected` with the reason, so the model rewrites
      // only those in the same turn.
      const rejected = []
      const accepted = []
      for (const entry of requested) {
        const unit = index.get(String(entry?.unitId))
        const summaryTokens = typeof entry?.summary === 'string' ? estimateTokens(entry.summary) : 0
        if (unit === undefined) rejected.push({ unitId: String(entry?.unitId), reason: 'not foldable now' })
        else if (typeof entry.summary !== 'string' || entry.summary.trim().length < MIN_SUMMARY_CHARS) {
          rejected.push({ unitId: unit.id, reason: `summary must be at least ${MIN_SUMMARY_CHARS} characters` })
        }
        // A thin summary of a large unit is refused before the fold: the unit
        // stays foldable, so the model can rewrite it in the same turn.
        else if (isThin(unit.tokens, summaryTokens)) {
          rejected.push({ unitId: unit.id, reason: fill(texts().tools.compressThin, { id: unit.id, tokens: unit.tokens, summary: summaryTokens, percent: Math.round(THIN_RATIO * 100), target: targetText(unit.tokens) }) })
        } else accepted.push({ unit, summary: entry.summary.trim() })
      }
      const folded = []
      const skipped = []
      for (const { unit, summary } of accepted) {
        try {
          // A fold earlier in this call shadows seqs the plan was built on (a
          // neighbour's span may reach into what was just folded): take the
          // unit's current span from a fresh plan before each fold.
          const current = available(session).index.get(unit.id) ?? unit
          const { text } = await foldUnit(depsFor(exec.agent), session, exec.agent, current, {}, { by: 'model', summary })
          const afterTokens = estimateTokens(text)
          folded.push({ unitId: unit.id, title: unit.title, fromSeq: current.fromSeq, toSeq: current.toSeq, tokens: unit.tokens, afterTokens, ratio: unit.tokens > 0 ? Number((afterTokens / unit.tokens).toFixed(3)) : null })
        } catch (error) {
          // One unit the transaction rejects must not sink the others; the model
          // sees why and can leave it for the engine or retry with a query.
          if (exec.signal?.aborted === true) throw error
          skipped.push({ unitId: unit.id, reason: String(error?.message ?? error) })
        }
      }
      return { folded, skipped, ...(rejected.length === 0 ? {} : { rejected }) }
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
        return { query, ...searchUnits([...tree.folds, ...undone], session, query, { offset }) }
      }
      const unitId = String(args.unitId)
      const record = unitOf(tree.folds, unitId) ?? unitOf(undone, unitId)
      if (record === undefined) throw new Error(`taskline recall: unknown or unfolded unit ${unitId}`)
      const messages = spanMessages(session, record.fromSeq, record.toSeq)
      let picked = messages
      if (query !== null) {
        picked = selectSnippets(messages, query)
        if (picked.length === 0) throw new Error(`taskline recall: nothing in ${unitId} matches "${query}"`)
      }
      const body = picked.map((message) => `[seq ${message.seq} · ${message.role}]\n${message.text}`).join('\n\n')
      const tokens = estimateTokens(body)
      const limit = readSettings().recall.maxTokens
      if (query === null && tokens > limit) {
        throw new Error(`taskline recall: ${unitId} is about ${tokens} tokens, above the ${limit} limit; pass a query to pull only the relevant passages`)
      }
      // The passages come back as this call's result: the harness places a tool
      // result behind its call by construction, where a message appended here
      // landed between the call and its result (ADR 0003).
      service.appendEvent(session, { op: 'recall', atSeq: session.seq, unitId, ...(query === null ? {} : { query }), chars: body.length })
      return { unitId, passages: picked.map(({ seq, role, text }) => ({ seq, role, text })), chars: body.length }
    },
  }

  return [compress, recall]
}
