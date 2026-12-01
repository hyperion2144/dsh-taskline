/**
 * The taskline compaction engine. It replaces `compaction-basic` inside every
 * agent preset (see host/hook.js) and keeps DSH's summarizer while deciding
 * WHAT folds and WHEN by attributed unit.
 */
import { ManualCompactionError, toolPairingBalancedAfter, toolPairingBalancedBefore } from '@deepseek-ai/dsh-compaction'
import { BasicCompactionEngine } from '@deepseek-ai/dsh-compaction-basic'
import { BlockAssembler, CONTEXT_WINDOW_EXCEEDED_CODE, LlmError, contentHasImage } from '@deepseek-ai/dsh-llm'
import { foldTaskEvents } from 'dsh-taskline-core/model'
import { eventAt } from 'dsh-taskline-core/attribution'
import { appendEvent, readEvents } from 'dsh-taskline-core/records'
import { readSettings } from 'dsh-taskline-core/settings'
import { ENGINE_MIN_FOLD_TOKENS, sessionPlan } from 'dsh-taskline-core/units'

import { foldUnit } from './fold/unit.js'
import { summarizeWithSpec } from './fold/summarizer.js'
import { appendNudge, nudgeState, nudgeText } from './nudge/state.js'
import { decide, foldOldest } from './policy/decide.js'
import { readPressure } from './policy/pressure.js'
import { registerTriggers } from './policy/triggers.js'

export const name = 'taskline-engine'

// cordis hands Service methods a proxied `this`; private fields do not survive that, so per-engine state lives in a WeakMap.
const LABELS = new WeakMap()

/** The LLM pieces the summarizer needs, handed in so fold/summarizer.js stays testable without a host. */
const LLM = Object.freeze({ BlockAssembler, LlmError, contentHasImage })

export class TasklineEngine extends BasicCompactionEngine {
  constructor(ctx, config) {
    // `auto: false` keeps the stock pressure / switch / overflow listeners off: taskline owns compaction.
    super(ctx, { ...(config ?? {}), auto: false })
    this.#registerTriggers()
  }

  /** Between-step pressure check and overflow recovery (policy/triggers.js). */
  #registerTriggers() {
    registerTriggers(this.ctx, this, CONTEXT_WINDOW_EXCEEDED_CODE)
  }

  get settings() {
    return readSettings()
  }

  /** Unit plan for an agent's session right now. */
  planFor(agent, options = {}) {
    const session = agent.session
    // DSH's pairing-balance reads `session.eventAt`, which answers undefined for
    // log segments a replayed session has not loaded; give it the snapshot lookup.
    const pairing = { surface: session.surface, eventAt: (seq) => eventAt(session, seq) }
    let tokenNodes = []
    try {
      // Priced like the pressure read: with the latest request header, so replayed
      // tool results carry their route price instead of an unpriced zero.
      tokenNodes = this.ctx.tokenMeter.measure(session, session.requestHeader?.()).nodes
    } catch {
      tokenNodes = []
    }
    return sessionPlan({
      session,
      tree: foldTaskEvents(readEvents(session)),
      tokenNodes,
      settings: this.settings,
      isBalancedBefore: (seq) => {
        try {
          return toolPairingBalancedBefore(pairing, seq)
        } catch {
          return true
        }
      },
      isBalancedAfter: (seq) => {
        try {
          return toolPairingBalancedAfter(pairing, seq)
        } catch {
          return true
        }
      },
      contextWindow: options.contextWindow,
    })
  }

  /** Transaction dependencies bound to this engine's summarizer and the DSH summary-error waterfall. */
  depsFor(agent) {
    return {
      meter: this.ctx.tokenMeter,
      summarize: (input, owner, signal) => this.summarize(input, owner, signal),
      recover: (error, owner, sourceEventSeqs, signal) => this.ctx.waterfall('compaction/summary-error', {
        session: agent.session,
        sourceEventSeqs,
        error,
        ...signal === undefined ? {} : { signal },
      }, () => false),
    }
  }

  /** One summarization request written to the taskline summary spec (fold/summarizer.js). */
  async summarize(input, agent, signal) {
    return summarizeWithSpec(LLM, this.ctx, this.config, input, agent, signal, LABELS.get(this) ?? [])
  }

  async fold(agent, unit, options) {
    LABELS.set(this, [`${unit.id} ${unit.title}`])
    return foldUnit(this.depsFor(agent), agent.session, agent, unit, options, { by: 'engine', trigger: options.trigger })
  }

  /**
   * Step-boundary entry point (DSH calls it on `agent/pre-step`) and overflow recovery.
   */
  async compactIfNeeded(agent, trigger, signal) {
    const session = agent.session
    // A model-free prune rewrites tool results on the surface, so it runs before the plan.
    if (trigger === 'context-overflow') this.ctx.get('toolResultPruner')?.pruneSession?.(session)
    const pressure = await readPressure(this.ctx, agent, signal)
    if (pressure === null || pressure.ratio === null) return null
    const tree = foldTaskEvents(readEvents(session))
    const plan = this.planFor(agent, { contextWindow: pressure.contextWindow ?? undefined })
    const candidates = [...plan.units, ...plan.refoldGroups]
    // Only units large enough to pay for a framed summary are worth an engine fold;
    // the model may still fold the small ones with its own summaries.
    const engineCandidates = candidates.filter((unit) => unit.tokens >= ENGINE_MIN_FOLD_TOKENS)
    const settings = this.settings
    const decision = trigger === 'context-overflow' ? 'fold' : decide({
      ratio: pressure.ratio,
      settings,
      nudge: nudgeState(tree, session),
      hasCandidates: candidates.length > 0,
      engineCandidates: engineCandidates.length > 0,
    })
    if (decision === 'nudge') {
      this.#nudge(session, plan, pressure)
      return null
    }
    if (decision !== 'fold') return null
    const targetTokens = pressure.contextWindow * settings.pressure.softRatio
    const { folded, failed, last } = await foldOldest({
      candidates: trigger === 'context-overflow' ? candidates : engineCandidates,
      replan: () => {
        const fresh = this.planFor(agent, { contextWindow: pressure.contextWindow ?? undefined })
        const all = [...fresh.units, ...fresh.refoldGroups]
        return trigger === 'context-overflow' ? all : all.filter((unit) => unit.tokens >= ENGINE_MIN_FOLD_TOKENS)
      },
      measure: () => this.ctx.tokenMeter.measure(session).totalTokens,
      targetTokens,
      minOne: trigger === 'context-overflow',
      maxBatchTokens: this.settings.fold?.maxBatchTokens,
      foldUnit: (unit, unitSignal) => this.fold(agent, unit, { trigger, signal: unitSignal }),
      signal,
    })
    for (const failure of failed) console.error('[taskline] fold failed', failure.unit.id, failure.error?.message ?? failure.error)
    if (trigger === 'context-overflow' && folded.length === 0 && candidates.length > 0) {
      throw new Error('compaction: no unit could be folded to recover from the context overflow')
    }
    return last
  }

  #nudge(session, plan, pressure) {
    const record = appendNudge(session, nudgeText(plan, pressure, this.settings), pressure)
    appendEvent(session, { op: 'nudge', ...record })
  }

  /** `/compact`: fold the oldest units until below the soft threshold, at least one, on an idle agent. */
  async compactNow(agent, signal, sourceCommandId) {
    signal.throwIfAborted()
    let entered = false
    try {
      return await agent.runMaintenance(async (agentSignal) => {
        entered = true
        const operationSignal = AbortSignal.any([agentSignal, signal])
        operationSignal.throwIfAborted()
        const session = agent.session
        const pressure = await readPressure(this.ctx, agent, operationSignal)
        const plan = this.planFor(agent, { contextWindow: pressure?.contextWindow ?? undefined })
        const all = [...plan.units, ...plan.refoldGroups]
        const sizable = all.filter((unit) => unit.tokens >= ENGINE_MIN_FOLD_TOKENS)
        // A manual compact tries the worthwhile units first; with only small ones left it
        // still honours the request.
        const candidates = sizable.length > 0 ? sizable : all
        if (candidates.length === 0) return null
        const targetTokens = pressure?.contextWindow > 0 ? pressure.contextWindow * this.settings.pressure.softRatio : 0
        const { last, failed } = await foldOldest({
          candidates,
          replan: () => {
            const fresh = this.planFor(agent, { contextWindow: pressure?.contextWindow ?? undefined })
            const all = [...fresh.units, ...fresh.refoldGroups]
            const sizable = all.filter((unit) => unit.tokens >= ENGINE_MIN_FOLD_TOKENS)
            return sizable.length > 0 ? sizable : all
          },
          measure: () => this.ctx.tokenMeter.measure(session).totalTokens,
          targetTokens,
          minOne: true,
          maxBatchTokens: this.settings.fold?.maxBatchTokens,
          foldUnit: (unit, unitSignal) => this.fold(agent, unit, {
            trigger: 'manual',
            owner: null,
            stability: 'selected-span',
            sourceCommandId,
            flush: async () => {
              await this.ctx.sessions.flush(session)
            },
            signal: unitSignal,
          }),
          signal: operationSignal,
        })
        if (last === null && failed.length > 0) throw failed[0].error
        return last
      })
    } catch (error) {
      if (error?.name === 'ManualCompactionError' || entered) throw error
      throw new ManualCompactionError('busy', 'manual compaction requires an idle agent with no waking queued work', { cause: error })
    }
  }

  /** External callers folding an explicit surface range with the engine's own summary. */
  async compactRegion(start, end, agent, signal) {
    const unit = { id: `range-${start}`, kind: 'task-segment', taskId: null, title: '指定区间', fromSeq: start, toSeq: end, tokens: 0 }
    const { result } = await this.fold(agent, unit, { signal })
    return result
  }
}

export default TasklineEngine
