/**
 * The engine's summarizer: the same cache-reusing one-shot call as DSH's own
 * (`summarizeWithLlm` in compaction-basic — replay the conversation prefix,
 * append one instruction as the final user message, keep text blocks only),
 * with the instruction replaced by the taskline summary spec. DSH's fixed
 * eight-section directive is a module constant that cannot be swapped, so an
 * engine fold through `super.summarize` would come out in the stock format
 * while model-written summaries follow the spec; with this call every fold —
 * engine, re-fold, model — is written to one format.
 */
import { texts } from 'dsh-taskline-core/i18n'

import { SUMMARY_OPEN_TAG } from '../transaction/frame.js'

/** The final user message of the summarization request: the units covered, the spec, the rules. */
export function summarizationInstruction(labels, t = texts()) {
  const covered = labels.length === 0
    ? ''
    : `The span above covers these taskline units: ${labels.join('; ')}. Start the checkpoint with one line naming them.\n\n`
  return [
    covered + t.summarySpec.long,
    '',
    'Rules:',
    `- Output only the checkpoint text: do not call any tool or take any other action.`,
    '- Do not mention this summarization request or that the context was compacted.',
    `- If the conversation already contains a ${SUMMARY_OPEN_TAG} block, it is a PRIOR checkpoint. Merge its still-true facts into the same four sections, drop what is stale, and never keep two checkpoints apart.`,
  ].join('\n')
}

/** Where the summarization request goes: the configured pair, else the conversation's route. */
function summarizationTarget(config, agent) {
  if (typeof config?.summarizationProvider === 'string' && config.summarizationProvider.length > 0) {
    return { provider: config.summarizationProvider, model: String(config.summarizationModel ?? '') }
  }
  const routed = agent?.session?.requestHeader?.()?.config
  if (routed !== undefined && routed.provider.length > 0 && routed.model.length > 0) return { provider: routed.provider, model: routed.model }
  if (agent?.options?.provider && agent?.options?.model) return { provider: agent.options.provider, model: agent.options.model }
  return undefined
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
 * @param input replayed conversation prefix (system head, tools, shadowed messages)
 * @param agent supplies tool history and the session id
 * @param labels the taskline units the span covers, as `id title`
 * @returns safe text-only summary blocks and the exact call envelope and output
 */
export async function summarizeWithSpec(platform, ctx, config, input, agent, signal, labels = []) {
  const target = summarizationTarget(config, agent)
  if (target === undefined) {
    throw new Error('no provider/model available for summarization: set both BasicCompactionConfig summarization fields, route one request, or set both AgentOptions fields')
  }
  const maxTokens = maxTokensFor(config, target)
  const reasoningEffort = reasoningFor(agent)
  const assembler = new platform.BlockAssembler()
  const messages = [
    ...input.messages,
    { role: 'user', content: [{ type: 'text', text: summarizationInstruction(labels) }] },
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
