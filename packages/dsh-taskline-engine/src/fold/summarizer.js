/**
 * The engine's summarizer: the same cache-reusing one-shot call as DSH's own
 * (`summarizeWithLlm` in compaction-basic — replay the conversation prefix,
 * append one instruction as the final user message, keep text blocks only),
 * with the instruction replaced by the taskline summary spec. DSH's fixed
 * eight-section directive is a module constant that cannot be swapped, so an
 * engine fold through `super.summarize` would come out in the stock format
 * while model-written summaries follow the spec; with this call every fold —
 * engine, re-fold, model — is written to one format.
 *
 * The prefix it replays is the conversation's own, through the span's end
 * (fold/replay.js). DSH's input replays the span alone, which reuses the
 * provider's cache only for a span that starts behind the system head; a span
 * further back was billed in full again, at the uncached price.
 */
import { fill, texts } from 'dsh-taskline-core/i18n'
import { estimateTokens } from 'dsh-taskline-core/recall'
import { measureCalibrated } from 'dsh-taskline-core/units'

import { SUMMARY_OPEN_TAG } from '../transaction/frame.js'
import { replayedPrefix } from './replay.js'

/** Room a replayed request needs over its own output cap: the instruction that replaces the tail after the span. */
const REPLAY_SLACK = 4096

/**
 * The auxiliary-model slot for engine-written summaries (`taskline-fold`, DSH 0.4).
 * The engine publishes it here from wherever it was mounted (engine.js); the
 * summarizer may run in another cordis realm than the row that declared it.
 */
export const FOLD_SLOT = Symbol.for('dsh-taskline.foldSlot')

/** The final user message of the summarization request: where the span lies inside a replay, the units covered, the spec, the rules. */
export function summarizationInstruction(labels, boundary = undefined, t = texts()) {
  // One section per unit, in the same shape the model writes for `compress`
  // (`## <unitId> <title>`): a batch that covers several tasks can then be
  // split per task on the fold page and recalled by the unit's own span.
  const covered = labels.length === 0
    ? ''
    : labels.length === 1
      ? `The span covers one taskline unit: ${labels[0]}. Start the checkpoint with the heading \`## ${labels[0]}\` and write its summary under it.\n\n`
      : `The span covers these taskline units, in this order: ${labels.join('; ')}. Write ONE section per unit, in that order, each starting with the heading \`## <unitId> <title>\` exactly as listed, each section written to the spec below on its own (a reader sees one task's section at a time).\n\n`
  return [
    // Inside a replay of the leading conversation the span is told apart by
    // where it opens and where it ends; sent alone, it is all there is.
    ...(boundary === undefined ? [] : [fill(t.summarySpec.replayBoundary[boundary.kind], { quote: boundary.quote }), '']),
    covered + t.summarySpec.long,
    '',
    'Rules:',
    `- Output only the checkpoint text: do not call any tool or take any other action.`,
    '- Do not mention this summarization request or that the context was compacted.',
    boundary === undefined
      ? `- If the conversation already contains a ${SUMMARY_OPEN_TAG} block, it is a PRIOR checkpoint. Merge its still-true facts into the same four sections, drop what is stale, and never keep two checkpoints apart.`
      : `- A ${SUMMARY_OPEN_TAG} block inside the span is a PRIOR checkpoint folded again: merge its still-true facts into the same four sections, drop what is stale, and never keep two checkpoints apart. One before the span is not folded and stays as it is: do not merge it in or repeat it.`,
    '- Keep every section heading exactly as listed: the fold is attributed per heading.',
  ].join('\n')
}

/**
 * Split a checkpoint into its per-unit sections by the `## <unitId> ...` headings.
 * @param text checkpoint text
 * @param units the units the checkpoint was written for (id and title), in order
 * @returns Map<unit id, section text>; a unit whose heading is missing maps to ''
 */
export function splitSections(text, units) {
  const out = new Map()
  const lines = String(text ?? '').split('\n')
  // Index of the line each unit's heading starts at, by id.
  const starts = new Map()
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^##\s+(\S+)(?:\s+(.*))?$/.exec(lines[index])
    if (match === null) continue
    const id = match[1]
    if (!starts.has(id) && units.some((unit) => unit.id === id)) starts.set(id, index)
  }
  for (const unit of units) {
    const from = starts.get(unit.id)
    if (from === undefined) {
      out.set(unit.id, '')
      continue
    }
    let to = lines.length
    for (const other of starts.values()) {
      if (other > from && other < to) to = other
    }
    out.set(unit.id, lines.slice(from, to).join('\n').trim())
  }
  return out
}

const SECTION_LABEL = /^(?:用户要求|关键事实|结论与决策|未完事项|Request|Key facts|Decisions|Open items)(?=$|[\s:：—–-])/i
const HEADING = /^#{1,6}\s/

/**
 * The body of a summary: its four labelled sections, without the title line the
 * spec asks for. The checkpoint carries a heading per unit already, so a title
 * kept as well would show twice. Text with no section label is left as it is.
 */
export function sectionBody(text) {
  const lines = String(text ?? '').split('\n')
  // A section label may be plain, bold, bulleted or a heading: compare without the marks.
  const labelOf = (line) => line.trim().replace(/^[>#\-*\s]+/, '').replace(/[*_`]+/g, '')
  const first = lines.findIndex((line) => SECTION_LABEL.test(labelOf(line)))
  if (first <= 0) return lines.join('\n').trim()
  // What precedes the first section is the title: headings, and at most one plain line.
  const lead = lines.slice(0, first).filter((line) => line.trim() !== '')
  if (lead.filter((line) => !HEADING.test(line.trim())).length > 1) return lines.join('\n').trim()
  return lines.slice(first).join('\n').trim()
}

/**
 * The text a unit's section carries, priced the same way as the unit's own
 * text: the summary body when it is smaller, nothing when it is not. A unit
 * must not grow because it was folded, whoever wrote the section — a section
 * that is not smaller keeps the unit out of the fold altogether (review #66).
 * Both sides go through one estimator: the node price of a replayed session is
 * a heuristic half of the route price, and mixing it in halved the thin floor
 * (review #67).
 * @param body the summary body written for the unit (no title line)
 * @param original the unit's own text, as recall returns it
 * @returns { tokens, originalTokens, smaller }
 */
export function sectionSize(body, original) {
  const text = String(body ?? '').trim()
  const source = String(original ?? '')
  const tokens = estimateTokens(text)
  const originalTokens = estimateTokens(source)
  return { tokens, originalTokens, smaller: text !== '' && (source === '' || tokens < originalTokens) }
}
/**
 * The conversation's own route: what the last request was sent as, else the agent's options.
 */
export function primaryRouteOf(agent) {
  const routed = agent?.session?.requestHeader?.()?.config
  if (routed !== undefined && routed.provider.length > 0 && routed.model.length > 0) return { provider: routed.provider, model: routed.model }
  if (agent?.options?.provider && agent?.options?.model) return { provider: agent.options.provider, model: agent.options.model }
  return undefined
}

const sameRoute = (a, b) => a !== undefined && b !== undefined && a.provider === b.provider && a.model === b.model

/**
 * Where the summarization request goes, and whether it is the conversation's own route.
 *
 * In order: the configured pair (the stock engine's dedicated summarization model);
 * else the auxiliary-model slot `taskline-fold` (DSH 0.4: the user's choice for this
 * task, default the primary model; absent before 0.4); else the conversation's route.
 *
 * `own` says the request goes to the conversation's own route — the only one that
 * may hold the conversation in its cache, so the only one the leading replay is
 * sent to. A slot that resolves elsewhere (the shared auxiliary model, or a pinned
 * pair) gets the span alone (ADR 0014).
 */
export async function summarizationTarget(config, agent, slot, signal) {
  if (typeof config?.summarizationProvider === 'string' && config.summarizationProvider.length > 0) {
    return { target: { provider: config.summarizationProvider, model: String(config.summarizationModel ?? '') }, own: false, requestedEffort: undefined }
  }
  const primary = primaryRouteOf(agent)
  if (slot !== undefined && slot !== null) {
    // An unreadable preference (a provider listing that did not answer, a request
    // aborted here) must not lose the fold: the conversation's route still folds it.
    let selection
    try {
      selection = await slot.resolve(primary, signal)
    } catch (error) {
      if (signal?.aborted) throw error
      selection = undefined
    }
    if (selection?.route !== undefined) {
      return {
        target: { provider: selection.route.provider, model: selection.route.model },
        own: sameRoute(selection.route, primary),
        requestedEffort: selection.requestedEffort,
      }
    }
  }
  if (primary === undefined) return undefined
  return { target: primary, own: true, requestedEffort: undefined }
}

/**
 * Output room the conversation's own requests leave. A replayed request ends
 * where the last one was still unchanged and asks for output on top, so it
 * fits wherever that one fitted as long as it asks for no more.
 */
async function outputRoom(ctx, agent, target) {
  const maxTokens = agent?.session?.requestHeader?.()?.config?.maxTokens
  if (Number.isFinite(maxTokens) && maxTokens > 0) return maxTokens
  try {
    return (await ctx.llm?.resolveModelInfo?.(target.provider, target.model))?.defaultMaxTokens
  } catch {
    return undefined
  }
}

/**
 * Whether the replayed request fits wherever the conversation's own requests
 * fit. It ends where the last one was still unchanged and asks for output on
 * top; the tail after the span, which it does not send, is room to spare, less
 * the instruction that takes the tail's place. Nothing to compare when either
 * output cap is unknown.
 */
async function replayFits(ctx, agent, input, target, maxTokens) {
  if (maxTokens === undefined) return true
  const room = await outputRoom(ctx, agent, target)
  if (!Number.isFinite(room) || room <= 0) return true
  try {
    const session = agent.session
    const endPos = session.surface.nodes.indexOf(input.endSeq)
    if (endPos === -1) return false
    const tail = measureCalibrated(ctx.tokenMeter, session).nodes.slice(endPos + 1).reduce((total, node) => total + (Number(node.tokens) || 0), 0)
    return maxTokens + REPLAY_SLACK <= room + tail
  } catch {
    return true
  }
}

function maxTokensFor(config, target) {
  const override = config?.modelPolicies?.find((policy) => policy.provider === target.provider && policy.model === target.model)
  return override?.maxTokens ?? config?.maxTokens
}

/**
 * The reasoning effort the conversation itself runs with. A model that refuses a
 * request that does not think (MiniMax M4: "requires adaptive thinking") refuses
 * the summary too, and the request without an effort is exactly such a request.
 */
function reasoningFor(agent) {
  return agent?.session?.requestHeader?.()?.config?.reasoningEffort ?? agent?.options?.reasoningEffort
}

/** Map a terminal summarization finish to its fail-closed error, as DSH does. */
function finishError(platform, finish) {
  switch (finish.kind) {
    case 'error':
    case 'aborted':
      return platform.LlmError.fromFailure(finish.failure)
    case 'max-tokens': {
      const error = new Error('summarization truncated at the token cap (incomplete checkpoint)')
      error.code = 'MAX_TOKENS'
      return error
    }
    default:
      return undefined
  }
}

/**
 * One summarization request in the taskline summary spec.
 * @param platform { BlockAssembler, LlmError, contentHasImage } from the host's LLM
 *        package, handed in so the module stays testable without a host
 * @param ctx context providing the LLM service
 * @param config the engine's resolved compaction config
 * @param input the span's own messages (the system head first) and, from
 *        buildSummarizationInput, the leading replay through the span's end
 * @param agent supplies tool history and the session id
 * @param options.labels the taskline units the span covers, as `id title`
 * @param options.replay false after an overflow: the conversation's last
 *        request was refused for its size, and one as long as that is refused too
 * @returns safe text-only summary blocks and the exact call envelope and output
 */
export async function summarizeWithSpec(platform, ctx, config, input, agent, signal, { labels = [], replay = true, instruction = undefined, outputTokens = undefined } = {}) {
  const latch = globalThis[FOLD_SLOT]
  let slot
  try {
    slot = latch === undefined || latch === null ? undefined : await latch.ready
  } catch {
    // A declaration the service refuses (a conflicting task) must not lose the fold:
    // the conversation's route still folds it.
    slot = undefined
  }
  const found = await summarizationTarget(config, agent, slot, signal)
  if (found === undefined) {
    throw new Error('no provider/model available for summarization: set both BasicCompactionConfig summarization fields, route one request, or set both AgentOptions fields')
  }
  const { target, own, requestedEffort } = found
  const maxTokens = outputTokens ?? maxTokensFor(config, target)
  // The slot's effort wins when the task has one; otherwise the request thinks
  // at the conversation's own level (reasoningFor).
  const reasoningEffort = requestedEffort ?? reasoningFor(agent)
  // dedicated summarization model has never seen the conversation and would be
  // billed for all of it.
  let replayed = null
  if (own && replay !== false && await replayFits(ctx, agent, input, target, maxTokens)) replayed = replayedPrefix(input)
  const assembler = new platform.BlockAssembler()
  const messages = [
    ...(replayed === null ? input.messages : replayed.messages),
    { role: 'user', content: [{ type: 'text', text: instruction ?? summarizationInstruction(labels, replayed === null ? undefined : replayed.opening) }] },
  ]
  const options = {
    provider: target.provider,
    model: target.model,
    messages,
    toolHistory: agent.session.toolHistory(),
    ...input.tools === undefined ? {} : { tools: [...input.tools] },
    ...maxTokens === undefined ? {} : { maxTokens },
    ...reasoningEffort === undefined ? {} : { reasoningEffort },
    sessionId: agent.session.id,
    purpose: 'compaction',
    ...signal === undefined ? {} : { signal },
  }
  for await (const chunk of ctx.llm.stream(options)) assembler.push(chunk)
  const error = finishError(platform, assembler.finish)
  if (error !== undefined) throw error

  const rawOutput = assembler.blocks()
  if (platform.contentHasImage(rawOutput)) throw new platform.LlmError('compaction summary cannot contain image output', 'UNSUPPORTED_CONTENT')
  const summary = rawOutput.filter((block) => block.type === 'text')
  if (!summary.some((block) => block.text.trim().length > 0)) {
    throw new Error('summarization produced no text summary content')
  }
  return {
    summary,
    rawOutput,
    llmStreamCall: true,
    provider: target.provider,
    model: target.model,
    ...maxTokens === undefined ? {} : { maxTokens },
    ...(assembler.usage === undefined ? {} : { usage: assembler.usage }),
  }
}

/**
 * The verdict of a `nudgeModelDecided` side call: strict JSON
 * {"worthwhile": true} answers yes — anything else, garbage included, no.
 */
export function worthwhileOf(text) {
  const raw = String(text ?? '')
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start === -1 || end <= start) return false
  try {
    return JSON.parse(raw.slice(start, end + 1))?.worthwhile === true
  } catch {
    return false
  }
}
