/**
 * The taskline compaction engine. It replaces `compaction-basic` inside every
 * agent preset (see host/hook.js) and writes its own summaries (fold/summarizer.js,
 * on the conversation's replayed prefix) while deciding WHAT folds and WHEN by
 * attributed unit.
 *
 * When it acts (ADR 0009, ADR 0010, ADR 0013):
 *   - every step below the hard line, while `fold.pruneToolResults` is on (off
 *     by default), large tool results of closed tasks and gaps outside the open
 *     turn, the last closed turn and the protected window are pruned in place
 *     (free of any summary call, the original one `recall` away);
 *   - at the growth gate (the context grew a step since its lowest level after
 *     the last nudge or fold, and the foldable mass is worth a nudge) the model
 *     is nudged anywhere in the turn, and with `autoFold` on the engine folds
 *     one step from the tail of what it leaves unanswered;
 *   - past the hard line the engine folds whatever it takes, in steps: the
 *     units under normal protection, then the pruner over the whole surface,
 *     then the ones no summary made smaller (truncated), then what only the
 *     retain window protects (the latest turn's head stays), then all but the
 *     last few nodes.
 */
import { ManualCompactionError, toolPairingBalancedAfter, toolPairingBalancedBefore } from '@deepseek-ai/dsh-compaction'
import { BasicCompactionEngine } from '@deepseek-ai/dsh-compaction-basic'
import { BlockAssembler, CONTEXT_WINDOW_EXCEEDED_CODE, LlmError, contentHasImage } from '@deepseek-ai/dsh-llm'
import { foldTaskEvents } from 'dsh-taskline-core/model'
import { eventAt, positionOf, surfaceSeqs, turnLayout } from 'dsh-taskline-core/attribution'
import { appendEvent, readEvents, surfaceFor } from 'dsh-taskline-core/records'
import { readSettings } from 'dsh-taskline-core/settings'
import { ENGINE_MIN_FOLD_TOKENS, TOOL_RESULT_MIN_TOKENS, calibratedMeter, measureCalibrated, pressureLines, promptTokensOf, recommendUnits, sessionPlan, sessionRetain } from 'dsh-taskline-core/units'

import { foldUnit } from './fold/unit.js'
import { dshPlatform } from './transaction/platform.js'
import { summarizeWithSpec, worthwhileOf } from './fold/summarizer.js'
import { isTruncatedCheckpoint } from './fold/truncate.js'
import { appendNudge, nudgeState, nudgeText, oversizedText, t1StallOf } from './nudge/state.js'
import { decideNudge, foldOldest, reachWindow, uncoveredTaskStarts } from './policy/decide.js'
import { pruneToolResults } from './policy/prune.js'
import { charsOf } from 'dsh-taskline-core/units'
import { storeToolResults } from './policy/ccr.js'
import { fill, texts } from 'dsh-taskline-core/i18n'
import { toolTitle } from './policy/ccr.js'
import { absorbToolResults } from './policy/absorb.js'
import { readPressure } from './policy/pressure.js'
import { registerTriggers } from './policy/triggers.js'
import { engineFoldable, rememberUnfoldable } from './policy/unfoldable.js'


// A session that arrives with ready mass drains it without waiting for a full step of new tokens (bili firstSightMassReady's usage gate).
const FIRST_SIGHT_SHARE = 0.45
export const name = 'taskline-engine'

// Spans the engine found it cannot make smaller (policy/unfoldable.js), keyed by
// the context: a proxied `this` need not be the same object twice.
const UNFOLDABLE = new WeakMap()

// An exempt tool result is a unit inside the protected window (units/plan.js).
// It folds alone: batched with a unit before the window, the one span that
// replaces both would run across the window itself and swallow the nodes in
// it as loose ones.
const FOLDS_ALONE = (unit) => unit.kind === 'tool-result'

// The fold tools run in the host plugin, which is this engine's parent context:
// it cannot reach a service a child provides, so the summarizer travels on a
// global symbol like the settings do.
const SUMMARIZER = Symbol.for('dsh-taskline.summarizer')

/** An overflow the provider reported is recovered by a good deal, whatever the measured ratio says. */
const OVERFLOW_TRIM = 0.3

/** The LLM pieces the summarizer needs, handed in so fold/summarizer.js stays testable without a host. */
const LLM = Object.freeze({ BlockAssembler, LlmError, contentHasImage })

/** Position of one of a unit's ends on the surface; -1 when it is not there. */
function positionOn(nodes, entry, side) {
  const seq = side === 'from' ? entry.fromSeq : entry.toSeq
  const direct = nodes.indexOf(seq)
  if (direct !== -1) return direct
  const known = side === 'from' ? entry.fromPos : entry.toPos
  return Number.isFinite(known) && nodes[known] === seq ? known : -1
}

const logError = (error) => (error instanceof Error ? error.message : String(error))

export class TasklineEngine extends BasicCompactionEngine {
  constructor(ctx, config) {
    // `auto: false` keeps the stock pressure / switch / overflow listeners off: taskline owns compaction.
    super(ctx, { ...(config ?? {}), auto: false })
    this.#registerTriggers()
    globalThis[SUMMARIZER] = (input, agent, signal, labels) => this.summarize(input, agent, signal, labels)
    // The task tools' shrink pass (review #104): a close or a split of an over-ceiling
    // task stores its largest results the way CCR does before the check runs. The
    // core host reads this off a global symbol, like the summarizer, so a core and
    // an engine loaded in different realms still find each other.
    globalThis[Symbol.for('dsh-taskline.shrinkUnit')] = (session, taskId, limit) => this.shrinkUnitFor(session, taskId, limit)
    // cordis may hand a service method out and call it on a proxy receiver
    // (`ctx.compaction.compactNow(...)`): a private member then throws
    // "Receiver must be an instance of class" — exactly what /compact hit.
    // Bind the public surface to the real instance.
    try {
      for (const name of ['compactIfNeeded', 'compactNow', 'compactRegion', 'fold', 'summarize', 'shrinkUnitFor', 'planFor', 'retainFor']) {
        if (typeof this[name] === 'function') this[name] = this[name].bind(this)
      }
    } catch {
      // A sealed service keeps its prototype methods; the proxy path then stays as is.
    }
  }

  /** Between-step pressure check and overflow recovery (policy/triggers.js). */
  #registerTriggers() {
    registerTriggers(this.ctx, this, CONTEXT_WINDOW_EXCEEDED_CODE)
  }

  get settings() {
    return readSettings()
  }

  #unfoldable() {
    if (UNFOLDABLE.get(this.ctx) === undefined) UNFOLDABLE.set(this.ctx, new Set())
    return UNFOLDABLE.get(this.ctx)
  }

  /** Unit plan for an agent's session right now. */
  planFor(agent, options = {}) {
    return sessionPlan({ ...this.#plannerInputs(agent), contextWindow: options.contextWindow })
  }

  /**
   * The plan a nudge names its units from: the core service's, the one `compress`
   * checks units against (`available` in host/tools.js). The engine's own plan
   * is the fallback when the core service is not in reach.
   */
  nudgePlan(agent, contextWindow, tree) {
    const session = agent.session
    const service = typeof this.ctx.get === 'function' ? this.ctx.get('taskline') : undefined
    if (service !== undefined && service !== null && typeof service.planOf === 'function') {
      try {
        return service.planOf(session, tree ?? service.treeOf(session), { contextWindow })
      } catch {
        // The engine's own plan below.
      }
    }
    return this.planFor(agent, { contextWindow })
  }

  /** The forced fold's plan (units/retain.js): what still folds when normal protection leaves too little. */
  retainFor(agent, options = {}) {
    return sessionRetain({ ...this.#plannerInputs(agent), contextWindow: options.contextWindow, level: options.level, needTokens: options.needTokens })
  }

  /** What both planners need from the host, resolved once. */
  #plannerInputs(agent) {
    const session = agent.session
    // DSH's pairing-balance reads `session.eventAt`, which answers undefined for
    // log segments a replayed session has not loaded; give it the snapshot lookup.
    const pairing = { surface: session.surface, eventAt: (seq) => eventAt(session, seq) }
    let tokenNodes = []
    try {
      // Priced like the pressure read: with the latest request header, so replayed
      // tool results carry their route price instead of an unpriced zero.
      tokenNodes = measureCalibrated(this.ctx.tokenMeter, session).nodes
    } catch {
      tokenNodes = []
    }
    return {
      session,
      tree: foldTaskEvents(readEvents(session), { surface: surfaceFor(session) }),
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
    }
  }

  /** Transaction dependencies bound to this engine's summarizer and the DSH summary-error waterfall. */
  depsFor(agent) {
    return {
      // Calibrated node prices (core units/pricing.js): the transaction compares a
      // checkpoint with `nodes[].tokens`, so it must see the prices the plan lists.
      meter: calibratedMeter(this.ctx.tokenMeter),
      platform: dshPlatform,
      record: appendEvent,
      summarize: (input, owner, signal, labels) => this.summarize(input, owner, signal, labels),
      recover: (error, owner, sourceEventSeqs, signal) => this.ctx.waterfall('compaction/summary-error', {
        session: agent.session,
        sourceEventSeqs,
        error,
        ...signal === undefined ? {} : { signal },
      }, () => false),
    }
  }

  /**
   * One summarization request written to the taskline summary spec (fold/summarizer.js).
   * @param labels the taskline units the span covers, as `id title`
   * @param replay false after an overflow: the conversation's last request was
   *        refused for its size, and one as long as that one is refused too
   */
  async summarize(input, agent, signal, labels = [], replay = true) {
    return summarizeWithSpec(LLM, this.ctx, this.config, input, agent, signal, { labels, replay })
  }

  /**
   * The side call behind `compress.nudgeModelDecided`: the conversation's own
   * cached prefix plus one short question (bili's nudge-model decision). A
   * strict JSON {"worthwhile": true} answers yes; anything else, an error or
   * an abort answers no.
   */
  async #modelDecides(agent, signal) {
    const session = agent.session
    const nodes = session.surface.nodes
    const head = nodes.length > 0 ? session.eventAt?.(nodes[0]) : undefined
    const from = head?.type === 'system/message' ? 1 : 0
    if (nodes.length <= from) return false
    const system = from === 1 ? session.deriveEventMessage?.(head) : null
    const prefix = nodes.slice(from).map((seq) => session.deriveEventMessage?.(session.eventAt(seq))).filter((message) => message !== null && message !== undefined)
    const replay = system === null ? prefix : [system, ...prefix]
    if (replay.length === 0) return false
    const question = 'You are asked, out of band, whether the conversation should compress part of its history now. Judge only from the conversation above: is there content the current task no longer needs that a compress call should fold? Answer with STRICT JSON and nothing else: {"worthwhile": true} or {"worthwhile": false}.'
    try {
      const header = session.requestHeader?.()
      const { summary } = await summarizeWithSpec(LLM, this.ctx, this.config, {
        ...(header?.tools === undefined ? {} : { tools: header.tools }),
        messages: replay,
        replay,
        spanAt: replay.length - 1,
      }, agent, signal, {
        instruction: question,
        outputTokens: Math.max(1, Math.round(this.settings.compress?.nudgeDecisionMaxTokens ?? 200)),
      })
      return worthwhileOf(summary.map((block) => block.text ?? '').join(''))
    } catch {
      return false
    }
  }

  /**
   * Fold one unit or one batch with the engine's own summary. The batch's span
   * reaches to the protected window: the nodes between its last unit and the
   * window are unprotected history too, and leaving them out would keep an
   * unchanged tail after the replacement that the provider re-bills all the
   * same. Every unit the plan offers inside the reached span joins the batch,
   * so the record names all it replaced; the span never reaches across a unit
   * the plan offers beyond the window. The end still has to be balanced.
   * A forced batch (`reach: false`) tiles its span already and folds as it is.
   */
  async fold(agent, unit, options = {}) {
    const session = agent.session
    // The units came from an earlier plan; a fold in between moved the surface,
    // so each is resolved again against the plan as it is now, and the window,
    // the offered units and the checkpoints come from that same plan.
    const plan = options.planOf === undefined ? this.planFor(agent) : options.planOf()
    const fresh = new Map([...(plan.units ?? []), ...(plan.refoldGroups ?? [])].map((entry) => [entry.id, entry]))
    const initial = (Array.isArray(unit) ? unit : [unit]).map((entry) => fresh.get(entry.id) ?? entry)
    const nodes = session.surface.nodes
    let batch
    let end
    if (options.reach === false) {
      batch = initial.map((entry) => ({ entry, from: positionOn(nodes, entry, 'from') })).sort((left, right) => left.from - right.from).map((item) => item.entry)
      end = batch[batch.length - 1].toSeq
    } else {
      const offered = options.offered === undefined ? [...plan.units, ...plan.refoldGroups] : options.offered()
      // The span never cuts into a task no unit of the batch or the plan covers
      // (uncoveredTaskStarts): a task still open, or one whose unit the plan does
      // not offer yet, folds whole later under its own id. A unit of the batch
      // that lies beyond such a place waits for the next fold.
      const reach = reachWindow(initial, nodes, options.windowEnd ?? plan.protectedSeq, (seq) => {
        try {
          return toolPairingBalancedAfter({ surface: session.surface, eventAt: (at) => eventAt(session, at) }, seq)
        } catch {
          return false
        }
      }, offered, [...(options.obstacles ?? plan.checkpoints ?? []), ...uncoveredTaskStarts(nodes, plan.taskAt, [...initial, ...offered])])
      batch = reach.batch.filter((entry) => positionOn(nodes, entry, 'to') <= nodes.indexOf(reach.end))
      end = reach.end
    }
    // The units this fold's summary covers, and whether its request may replay
    // the leading conversation, travel with the fold's own dependencies: two
    // agents folding at once never read each other's.
    const labels = batch.map((entry) => `${entry.id} ${entry.title ?? ''}`.trim())
    const replay = options.trigger !== 'context-overflow'
    const deps = { ...this.depsFor(agent), summarize: (input, owner, signal, names) => this.summarize(input, owner, signal, names ?? labels, replay) }
    return foldUnit(deps, session, agent, batch, { ...options, end }, { trigger: options.trigger })
  }

  /**
   * Step-boundary entry point (DSH calls it on `agent/pre-step`) and overflow recovery.
   */
  async compactIfNeeded(agent, trigger, signal) {
    const session = agent.session
    const settings = this.settings
    const measure = () => this.#totalOf(session)
    // A model-free prune rewrites tool results on the surface, so it runs before the plan.
    if (trigger === 'context-overflow') this.#prune(agent, { all: true })
    let pressure = await readPressure(this.ctx, agent, signal)
    if (pressure === null || pressure.ratio === null) return null
    // The bands judge the model's window; the hard line is capped by what a request can fill (units/protect.js).
    const lines = pressureLines({ contextWindow: pressure.contextWindow, usableWindow: pressure.usableWindow, settings, fold: settings.fold })
    // Past the hard line (or on an overflow) the engine folds whatever it takes;
    // below it the model is nudged and may fold anywhere in the turn (ADR 0010).
    const hard = trigger === 'context-overflow' || pressure.totalTokens >= lines.hardTokens
    // Prune (ADR 0010), only while `fold.pruneToolResults` is on (off by default):
    // large results of closed tasks and gaps, outside the open turn, the last
    // closed turn and the fold plan's protected window, are cut in place as soon
    // as they are eligible — the stock engine's own prune, free of any summary
    // call. Past the hard line this switch no longer applies. The pressure is
    // read again afterwards.
    // CCR (billion-context's ccr, on by default): large tool results are stored
    // once on arrival, wherever they sit — the original stays in the log, the
    // surface shows a placeholder with the retrieval pointer. The pressure is
    // read again afterwards.
    if (!hard && settings.compress?.ccr?.enabled !== false) {
      const stored = this.#store(agent)
      if (stored.length > 0) {
        const totalTokens = measure()
        pressure = { ...pressure, totalTokens, ratio: totalTokens / pressure.contextWindow, wallRatio: pressure.usableWindow === null ? null : totalTokens / pressure.usableWindow }
        this.ctx.logger?.info?.(`taskline stored ${stored.length} large tool result(s) (ccr)`)
      }
    }
    // Absorb (billion-context's absorb, off by default; CCR has priority):
    // results the store did not handle get a forced prompt to fold them right away.
    if (!hard && settings.compress?.absorb?.enabled === true) {
      const prompted = this.#absorb(agent, pressure)
      if (prompted.length > 0) this.ctx.logger?.info?.(`taskline prompted absorb on ${prompted.length} large tool result(s)`)
    }
    if (!hard) return this.#atGate(agent, pressure, lines, signal)
    const goal = trigger === 'context-overflow' ? Math.min(lines.hardTokens, Math.floor(measure() * (1 - OVERFLOW_TRIM))) : lines.hardTokens
    return this.#forced(agent, { trigger, signal, lines, goal, measure, contextWindow: pressure.usableWindow })
  }

  /**
   * What a prune pass reads from the session, or null when the host has no
   * tool-result pruner.
   */
  #pruneInput(agent) {
    const session = agent.session
    const pruner = this.ctx.get('toolResultPruner')
    if (pruner === undefined || pruner === null || typeof pruner.pruneContent !== 'function') return null
    const header = session.requestHeader?.()
    // Pricing only labels the placeholder: a meter that cannot answer must not abort
    // the pass, or the close it exists to enable fails for a cosmetic reason.
    let priced = new Map()
    try {
      priced = new Map(measureCalibrated(this.ctx.tokenMeter, session, header).nodes.map((node) => [node.seq, Math.max(Number(node.tokens) || 0, Number(node.heuristicTokens) || 0)]))
    } catch {
      priced = new Map()
    }
    const names = new Map()
    for (const event of session.snapshotEvents?.() ?? []) {
      if (event?.type === 'tool/call' && typeof event.data?.callId === 'string') names.set(event.data.callId, event.data.name ?? null)
    }
    const { turns, openTurn } = turnLayout(session)
    // What stays whole: the fold plan's protected window, and every result of a
    // task that is still open (its old turns are the model's to fold).
    const plan = this.planFor(agent)
    const tree = foldTaskEvents(readEvents(session), { surface: surfaceFor(session) })
    return {
      session,
      pruner,
      meter: this.ctx.tokenMeter,
      nodes: session.surface.nodes,
      turns,
      openTurn,
      protectedFrom: plan.protectedFrom ?? 0,
      taskAt: plan.taskAt,
      isOpenOf: (taskId) => {
        const task = tree.tasks.get(taskId)
        return task !== undefined && task.status !== 'done' && task.status !== 'retired'
      },
      priceOf: (seq) => priced.get(seq) ?? 0,
      toolOf: (seq) => {
        const callId = eventAt(session, seq)?.data?.message?.toolCallId
        return typeof callId === 'string' ? names.get(callId) ?? null : null
      },
    }
  }

  /** Prune large tool results in place (policy/prune.js); `all` is the hard line's pass over everything. */
  #prune(agent, { all = false } = {}) {
    const input = this.#pruneInput(agent)
    if (input === null) return []
    try {
      // `all`: past the hard line every large result goes, the open turn's and an open task's too.
      return pruneToolResults({
        ...input,
        record: appendEvent,
        openTurn: all ? null : input.openTurn,
        protectedFrom: all ? 0 : input.protectedFrom,
        isOpenOf: all ? undefined : input.isOpenOf,
        minTokens: all ? 0 : TOOL_RESULT_MIN_TOKENS,
        keepLastTurn: !all,
      })
    } catch (error) {
      console.error('[taskline] prune failed:', logError(error))
      return []
    }
  }


  /** CCR (policy/ccr.js): store large tool results once, wherever they sit. */
  #store(agent) {
    const settings = this.settings
    if (settings.compress?.ccr?.enabled === false) return []
    const session = agent.session
    const header = session.requestHeader?.()
    const priced = new Map(measureCalibrated(this.ctx.tokenMeter, session, header).nodes.map((node) => [node.seq, Math.max(Number(node.tokens) || 0, Number(node.heuristicTokens) || 0)]))
    const names = new Map()
    const tree = foldTaskEvents(readEvents(session), { surface: surfaceFor(session) })
    const callArgs = new Map()
    for (const event of session.snapshotEvents?.() ?? []) {
      if (event?.type !== 'tool/call' || typeof event.data?.callId !== 'string') continue
      names.set(event.data.callId, event.data.name ?? null)
      callArgs.set(event.data.callId, event.data.arguments)
    }
    const toolOf = (seq) => {
      const callId = eventAt(session, seq)?.data?.message?.toolCallId
      return typeof callId === 'string' ? names.get(callId) ?? null : null
    }
    // The call's arguments, parsed: the placeholder's title prefers the command
    // the call carried (bili's buildStoredPlaceholder, kernel/src/ccr.ts #352).
    const argsOf = (seq) => {
      const callId = eventAt(session, seq)?.data?.message?.toolCallId
      const raw = typeof callId === 'string' ? callArgs.get(callId) : undefined
      if (raw !== null && typeof raw === 'object') return raw
      if (typeof raw !== 'string' || raw.length === 0) return undefined
      try { return JSON.parse(raw) } catch { return undefined }
    }
    // Taskline's own results are status JSON; protected tools stay whole.
    const exclude = new Set(['task_tree', 'task_tasks', 'task_read', 'compress', 'recall', 'taskline_retrieve', ...(settings.compress?.protectedTools ?? []).map(String), ...(settings.compress?.ccr?.excludeTools ?? []).map(String)])
    const storedSeqs = new Set([...tree.ccrs, ...tree.prunes].map((entry) => entry.seq))
    try {
      return storeToolResults({
        session,
        meter: this.ctx.tokenMeter,
        nodes: session.surface.nodes,
        priceOf: (seq) => priced.get(seq) ?? 0,
        toolOf,
        argsOf,
        minTokens: Math.max(1000, Math.round(settings.compress?.ccr?.minToolTokens ?? 4000)),
        excludeTools: exclude,
        storedSeqs,
        maxHeadChars: Math.max(24, Math.round(settings.compress?.ccr?.maxHeadChars ?? 96)),
        record: appendEvent,
        headOf: (seq, maxChars) => {
          const content = eventAt(session, seq)?.data?.message?.content
          if (!Array.isArray(content)) return ''
          return content.map((block) => (block?.type === 'text' ? String(block.text ?? '') : '')).join('\n').trim().slice(0, maxChars)
        },
      })
    } catch (error) {
      console.error('[taskline] ccr store failed:', logError(error))
      return []
    }
  }

  /**
   * The shrink pass the task tools call before validating a close or a split
   * (review #104): store the task's largest tool results the way CCR does until
   * its characters fit the unit ceiling. No boundary is drawn — the unit keeps
   * its span, its results just become placeholders that `recall` restores.
   * @param session the session holding the task
   * @param taskId the task to shrink
   * @param limit the unit ceiling in characters
   * @returns how many results were stored
   */
  shrinkUnitFor(session, taskId, limit) {
    const settings = this.settings
    const maxChars = Math.max(1000, Math.round(Number(limit) || 40000))
    const tree = foldTaskEvents(readEvents(session), { surface: surfaceFor(session) })
    const task = tree.tasks.get(taskId)
    if (task === undefined) return { replaced: 0, reason: `unknown task ${taskId}` }
    // `surfaceSeqs` is the reader the rest of the plugin uses; `session.surface.nodes`
    // is the host's own shape and may not be there at all.
    const nodes = surfaceSeqs(session)
    // A task's anchors leave the surface once earlier history is folded: relocate them
    // the way every other reader does, or the pass silently returns null on exactly the
    // old tasks it exists for.
    const startPos = positionOf(session, task.start.anchorSeq, 'start')
    if (startPos < 0) return { replaced: 0, reason: `the task start ${task.start?.anchorSeq} is not on the surface` }
    const endPos = task.end === undefined ? nodes.length - 1 : positionOf(session, task.end.anchorSeq)
    const to = endPos < 0 ? nodes.length - 1 : endPos
    if (to < startPos) return { replaced: 0, reason: 'the task has no span on the surface' }
    const header = session.requestHeader?.()
    // The surface's text, not the log's: stored results already show as placeholders.
    const charsNow = charsOf(session)(nodes[startPos], nodes[to])
    if (charsNow <= maxChars) return { replaced: 0, reason: `it already fits (${charsNow} <= ${maxChars})` }
    const priced = new Map(measureCalibrated(this.ctx.tokenMeter, session, header).nodes.map((node) => [node.seq, Math.max(Number(node.tokens) || 0, Number(node.heuristicTokens) || 0)]))
    const stored = new Set([...tree.ccrs, ...tree.prunes].map((entry) => entry.seq))
    const candidates = []
    for (let position = startPos; position <= to; position += 1) {
      const seq = nodes[position]
      if (stored.has(seq)) continue
      // Only a current tool result may be replaced as one: the surface refuses a
      // `tool/result` swap aimed at an assistant or user message, and this pass is
      // about stored tool output anyway.
      const event = eventAt(session, seq)
      if (event?.type !== 'tool/result') continue
      const content = event?.data?.message?.content
      if (!Array.isArray(content)) continue
      if (content.some((block) => block?.type !== 'text')) continue
      const chars = content.map((block) => String(block?.text ?? '')).join('').length
      candidates.push({ seq, chars })
    }
    if (candidates.length === 0) return { replaced: 0, reason: 'no plain-text tool result to replace in this span' }
    // Largest first: the fewest results that bring the unit under the ceiling.
    candidates.sort((left, right) => right.chars - left.chars)
    const need = charsNow - maxChars
    const chosen = []
    let saved = 0
    const headChars = Math.max(24, Math.round(settings.compress?.ccr?.maxHeadChars ?? 96))
    for (const candidate of candidates) {
      chosen.push(candidate.seq)
      saved += Math.max(0, candidate.chars - headChars)
      if (saved >= need) break
    }
    const names = new Map()
    const callArgs = new Map()
    for (const event of session.snapshotEvents?.() ?? []) {
      if (event?.type !== 'tool/call' || typeof event.data?.callId !== 'string') continue
      names.set(event.data.callId, event.data.name ?? null)
      callArgs.set(event.data.callId, event.data.arguments)
    }
    const toolOf = (seq) => {
      const callId = eventAt(session, seq)?.data?.message?.toolCallId
      return typeof callId === 'string' ? names.get(callId) ?? null : null
    }
    const argsOf = (seq) => {
      const callId = eventAt(session, seq)?.data?.message?.toolCallId
      const raw = typeof callId === 'string' ? callArgs.get(callId) : undefined
      if (raw !== null && typeof raw === 'object') return raw
      if (typeof raw !== 'string' || raw.length === 0) return undefined
      try { return JSON.parse(raw) } catch { return undefined }
    }
    const exclude = new Set(['task_tree', 'task_tasks', 'task_read', 'compress', 'recall', 'taskline_retrieve', ...(settings.compress?.protectedTools ?? []).map(String), ...(settings.compress?.ccr?.excludeTools ?? []).map(String)])
    try {
      let replaced = 0
    for (const seq of chosen.sort((left, right) => right - left)) {
      const event = eventAt(session, seq)
      const message = event?.data?.message
      if (message === null || message === undefined || !Array.isArray(message.content)) continue
      const original = message.content.map((block) => (block?.type === 'text' ? String(block.text ?? '') : '')).join('\n')
      const head = original.trim().slice(0, headChars)
      const placeholder = fill(texts().tools.ccrPlaceholder, {
        seq,
        tool: toolOf(seq) ?? '',
        tokens: priced.get(seq) ?? 0,
        title: toolTitle(argsOf(seq), head, headChars),
      })
      // The same pair the prune pass writes: the shadow record names what the
      // replacement hides, and the surface applies the swap through it. A bare
      // tool/result replace without the shadow is not applied (review #104).
      session.append('compaction/prune', {
        shadowedRange: { start: seq, end: seq },
        shadowedSeqs: [seq],
        // The meter's message estimator is not part of every host generation: a label
        // the placeholder does not need must not abort the pass.
        shadowedTokenCount: Number(this.ctx.tokenMeter?.estimateMessage?.(message)) || 0,
      })
      session.append('tool/result', { ...event.data, message: { ...message, content: [{ type: 'text', text: placeholder }] } }, {
        surfaceOp: { op: 'replace', startSeq: seq, endSeq: seq },
        sourceEventSeqs: [seq],
      })
      appendEvent(session, { op: 'ccr', atSeq: session.seq, seq, tool: toolOf(seq), chars: placeholder.length })
      replaced += 1
    }
    // The caller shows this: a close that only succeeded because results were stored
    // must say so, or the ceiling never appears to have been hit at all.
    if (replaced === 0) return { replaced: 0, reason: 'the session refused every replacement' }
      // Re-measure instead of subtracting: the close check reads the same measure, and an
      // arithmetic estimate disagreed with it by tens of thousands of characters.
      const after = charsOf(session)(task.start?.anchorSeq, task.end?.anchorSeq ?? nodes[nodes.length - 1])
      return { replaced, fromChars: charsNow, toChars: Number.isFinite(after) ? after : Math.max(0, charsNow - saved) }
    } catch (error) {
      return { replaced: 0, reason: `the store pass threw: ${error?.message ?? error}` }
    }
  }
  /** The context's size in the provider's count (core units/pricing.js): the number every line is drawn against. */

  /** Absorb (policy/absorb.js): results the CCR pass did not handle get a forced fold prompt. */
  #absorb(agent, pressure) {
    const settings = this.settings
    if (settings.compress?.absorb?.enabled !== true) return []
    const session = agent.session
    const header = session.requestHeader?.()
    const priced = new Map(measureCalibrated(this.ctx.tokenMeter, session, header).nodes.map((node) => [node.seq, Math.max(Number(node.tokens) || 0, Number(node.heuristicTokens) || 0)]))
    const names = new Map()
    for (const event of session.snapshotEvents?.() ?? []) {
      if (event?.type === 'tool/call' && typeof event.data?.callId === 'string') names.set(event.data.callId, event.data.name ?? null)
    }
    const tree = foldTaskEvents(readEvents(session), { surface: surfaceFor(session) })
    const exclude = new Set(['task_tree', 'task_tasks', 'task_read', 'compress', 'recall', 'taskline_retrieve', ...(settings.compress?.protectedTools ?? []).map(String), ...(settings.compress?.absorb?.excludeTools ?? []).map(String)])
    const handled = new Set([...tree.ccrs, ...tree.prunes].map((entry) => entry.seq))
    try {
      return absorbToolResults({
        session,
        meter: this.ctx.tokenMeter,
        nodes: session.surface.nodes,
        priceOf: (seq) => priced.get(seq) ?? 0,
        toolOf: (position) => {
          const callId = eventAt(session, session.surface.nodes[position])?.data?.message?.toolCallId
          return typeof callId === 'string' ? names.get(callId) ?? null : null
        },
        minTokens: Math.max(1000, Math.round(settings.compress?.absorb?.minToolTokens ?? 4000)),
        excludeTools: exclude,
        handledSeqs: handled,
        contextPct: settings.compress?.absorb?.contextThresholdPct ?? 0,
        usageRatio: pressure.ratio ?? 0,
      })
    } catch (error) {
      console.error('[taskline] absorb failed:', logError(error))
      return []
    }
  }
  #totalOf(session) {
    return measureCalibrated(this.ctx.tokenMeter, session).totalTokens
  }

  /** Below the hard line: billion-context's nudge chain decides whether a nudge goes out and which tier it names. */
  async #atGate(agent, pressure, lines, signal) {
    const session = agent.session
    const settings = this.settings
    const tree = foldTaskEvents(readEvents(session), { surface: surfaceFor(session) })
    // The plan the compress tool validates against (the core service's), so a
    // unit the nudge names is a unit compress accepts.
    const plan = this.nudgePlan(agent, pressure.contextWindow, tree)
    const nudge = nudgeState(tree, session, pressure.totalTokens)
    const decision = decideNudge({
      lines,
      usage: pressure.ratio,
      growth: Math.max(0, pressure.totalTokens - this.#lowWater(session, pressure.totalTokens)),
      firstSight: tree.nudges.length === 0 && pressure.ratio >= FIRST_SIGHT_SHARE,
      nudgeShown: nudge.active,
      masses: this.#tierMasses(plan),
      settings,
      t1Stalled: t1StallOf(tree),
      estimateStreak: this.#estimateStreak(session),
    })
    if (decision === null) {
      // A unit over the ceiling can be neither folded nor closed until the
      // model splits it (ADR 0021): say so on any step that finds one, whatever
      // the growth gate decided. Re-sent only when the set of over-ceiling units
      // changes, so the row does not repeat while the model works.
      if (this.#oversizedNudge(session, plan, lines)) return null
      return null
    }
    // `nudgeModelDecided`: a tier-1 reminder first asks the model whether now
    // is worth a compress (strict JSON yes). Emergency and distillation skip
    // the question.
    if (decision.tier === 1 && !decision.emergency && !decision.escalation && this.settings.compress?.nudgeModelDecided === true) {
      if (await this.#modelDecides(agent, signal) !== true) return null
    }
    this.#nudge(session, plan, pressure, lines, decision)
    return null
  }

  /**
   * The over-ceiling notice: sent on any step whose plan holds a unit over the
   * ceiling, whatever the growth gate says — such a unit can be neither folded
   * nor closed until the model splits it (ADR 0021). It repeats only when the
   * set of such units changed since the last notice.
   * @returns whether a notice was appended
   */
  #oversizedNudge(session, plan, lines) {
    const text = oversizedText(plan, lines)
    if (text === null) return false
    const signature = (plan.oversized ?? []).map((entry) => entry.taskId ?? `gap-${entry.fromSeq}`).join(',')
    const last = [...this.#records(session).nudges].reverse().find((entry) => entry.oversized !== undefined)
    if (last !== undefined && last.oversized === signature) return false
    const record = appendNudge(session, text, { totalTokens: this.#totalOf(session), ratio: null })
    appendEvent(session, { op: 'nudge', ...record, tier: 'oversized', oversized: signature })
    return true
  }

  #records(session) {
    return foldTaskEvents(readEvents(session), { surface: surfaceFor(session) })
  }

  /**
   * The tier masses the nudge chain arbitrates on, in tokens: tier 1 is the
   * foldable original units, tier 2 the resident tier-1 summaries (what a
   * distillation covers), tier 3 the resident tier-2 summaries. The counts
   * feed the count triggers (bili tiers.tier2Trigger / tier3Trigger).
   */
  #tierMasses(plan) {
    const tiers = plan.checkpointTiers ?? []
    let tier1Count = 0
    let tier1Summaries = 0
    let tier2Count = 0
    let tier2Summaries = 0
    plan.checkpoints.forEach((position, index) => {
      const tier = tiers[index] ?? 1
      if (tier === 1) { tier1Count += 1; tier1Summaries += plan.tokens[position] ?? 0 }
      else if (tier === 2) { tier2Count += 1; tier2Summaries += plan.tokens[position] ?? 0 }
    })
    const t1 = plan.units.reduce((sum, unit) => sum + (unit.tokens ?? 0), 0)
    return { t1, t2: tier1Summaries, t3: tier2Summaries, counts: { 1: tier1Count, 2: tier2Count } }
  }

  /** The lowest level the provider has counted for any request (bili's low-water baseline): growth climbs from here. */
  #lowWater(session, totalTokens) {
    let low = totalTokens
    for (const event of session.snapshotEvents?.() ?? []) {
      if (event?.type !== 'assistant/message') continue
      const prompt = promptTokensOf(event.data?.usage)
      if (prompt !== null && prompt < low) low = prompt
    }
    return low
  }

  /** Trailing requests without a provider usage: an estimate-grade meter defers the pressure band (bili's phantom-pressure guard). */
  #estimateStreak(session) {
    let streak = 0
    const events = session.snapshotEvents?.() ?? []
    for (let index = events.length - 1; index >= 0; index -= 1) {
      const event = events[index]
      if (event?.type !== 'assistant/message') continue
      if (promptTokensOf(event.data?.usage) === null) streak += 1
      else break
    }
    return streak
  }

  /**
   * Fold candidates oldest first until the measured total drops below the target.
   * @returns foldOldest's { folded, failed, last }
   */
  async #foldUnits(agent, options) {
    const { trigger, signal, measure, targetTokens, minOne, candidates, replan, offered, force, truncateOnly, reach, planOf, unfoldable } = options
    const passthrough = options.options ?? {}
    const { folded, failed, last } = await foldOldest({
      candidates,
      measure,
      targetTokens,
      minOne,
      maxBatchTokens: this.settings.fold?.maxBatchTokens,
      replan,
      offered,
      // A forced batch tiles its span and folds as it is; only a reaching batch
      // keeps units inside the protected window apart.
      ...(reach === false ? {} : { solo: FOLDS_ALONE }),
      foldUnit: (unit, unitSignal) => this.fold(agent, unit, { ...passthrough, trigger, signal: unitSignal, force, truncateOnly, reach, planOf, offered }),
      signal,
    })
    // A unit no summary made smaller (nor, in a forced fold, truncation) is no failure: it stays
    // as it is, and is not written again until its span moves.
    if (unfoldable !== undefined) rememberUnfoldable(unfoldable, folded, failed)
    for (const failure of failed.filter((entry) => entry.error?.code !== 'NOT_SMALLER')) console.error('[taskline] fold failed', failure.unit.id, logError(failure.error))
    return { folded, failed, last }
  }

  /**
   * Past the hard line (or on an overflow): fold whatever it takes, one step at a time, each the fallback for the one before.
   */
  async #forced(agent, { trigger, signal, lines, goal, measure, contextWindow }) {
    const session = agent.session
    const overflow = trigger === 'context-overflow'
    const unfoldable = this.#unfoldable()
    const all = () => {
      const plan = this.planFor(agent, { contextWindow })
      return [...plan.units, ...plan.refoldGroups]
    }
    const engineOnly = () => engineFoldable(all(), ENGINE_MIN_FOLD_TOKENS, unfoldable)
    // A forced fold offers what the plan does not, large enough to pay for the
    // replacement. A checkpoint a truncated section wrote is never folded again
    // on its own: cutting a cut text again saves a few tokens and re-bills the
    // whole tail. The retain levels leave out the spans a summary could not
    // make smaller; under normal protection those are offered and cut at once.
    const cuttable = (units) => units.filter((unit) => unit.fromSeq !== unit.toSeq || !isTruncatedCheckpoint(eventAt(session, unit.fromSeq)))
    const forcedUnits = (units) => engineFoldable(cuttable(units), ENGINE_MIN_FOLD_TOKENS, unfoldable)
    const cutAtOnce = () => engineFoldable(cuttable(all()), ENGINE_MIN_FOLD_TOKENS, new Set())
    // `truncateOnly` names units: the remembered keys are `id@from..to`.
    const truncateOnly = new Set([...unfoldable].map((key) => key.slice(0, key.indexOf('@'))))
    const normal = (force) => this.#foldUnits(agent, {
      trigger,
      signal,
      measure,
      // The forced fold aims for the goal: the hard line, or on an overflow the trimmed size.
      targetTokens: goal,
      minOne: overflow,
      candidates: force ? cutAtOnce() : engineOnly(),
      replan: force ? cutAtOnce : engineOnly,
      offered: () => this.planFor(agent, { contextWindow }).units,
      force,
      // A span already found not smaller is not written again: it is truncated at once.
      truncateOnly: force ? truncateOnly : undefined,
      unfoldable,
    })
    const forced = (level) => {
      const retainOf = () => this.retainFor(agent, { contextWindow, level, needTokens: Math.max(0, measure() - goal) })
      const units = () => {
        const span = retainOf()
        return span === null ? [] : forcedUnits(span.units)
      }
      return this.#foldUnits(agent, {
        trigger,
        signal,
        measure,
        targetTokens: goal,
        minOne: true,
        candidates: units(),
        replan: units,
        offered: units,
        force: true,
        reach: false,
        planOf: retainOf,
        unfoldable,
      })
    }
    const steps = [
      ['fold under normal protection', () => normal(false)],
      // Less lossy before more lossy: pruning keeps a result's head and tail and
      // needs no summary, while truncation and the retain window fold text away.
      ['prune every large tool result', () => {
        const pruned = this.#prune(agent, { all: true })
        return { folded: pruned.map((entry) => ({ unit: { id: `pruned-${entry.seq}` }, batch: [], outcome: {} })), failed: [], last: null }
      }],
      ['truncate what no summary made smaller', () => normal(true)],
      ['fold down to the retain window', () => forced('share')],
      ['fold all but the last nodes', () => forced('recent')],
    ]
    let landed = 0
    let last = null
    for (const [step, run] of steps) {
      if (measure() < goal) break
      try {
        const outcome = await run()
        landed += outcome.folded.length
        if (outcome.last !== null) last = outcome.last
      } catch (error) {
        if (signal?.aborted === true) throw error
        this.ctx.logger?.warn?.(`taskline forced fold, step "${step}" failed: ${logError(error)}`)
      }
    }
    if (overflow && landed === 0 && all().length > 0) {
      throw new Error('compaction: no unit could be folded to recover from the context overflow')
    }
    if (measure() >= goal) {
      this.ctx.logger?.warn?.(`taskline: the context is still above the ${overflow ? 'overflow goal' : 'hard line'} after the forced fold (${measure()} tokens, goal ${goal})`)
    }
    return last
  }

  #nudge(session, plan, pressure, lines, decision) {
    const masses = this.#tierMasses(plan)
    const record = appendNudge(session, nudgeText(plan, lines, decision, this.#breakdown(session, plan)), pressure)
    appendEvent(session, { op: 'nudge', ...record, tier: decision.tier, pendingT1: masses.t1 })
  }

  /** Context composition in tokens, for the nudge's breakdown line: system heads, tool results, resident summaries, conversation text. */
  #breakdown(session, plan) {
    let system = 0
    let tool = 0
    let summaries = 0
    let text = 0
    const heads = plan.heads ?? []
    const checkpoints = new Set(plan.checkpoints ?? [])
    const tiers = plan.checkpointTiers ?? []
    plan.nodes.forEach((seq, index) => {
      const tokens = plan.tokens[index] ?? 0
      if (heads[index]) { system += tokens; return }
      if (checkpoints.has(index)) { summaries += tokens; return }
      const event = eventAt(session, seq)
      if (event?.type === 'tool/result') tool += tokens
      else text += tokens
    })
    return { system, tool, summaries, text }
  }

  /** `/compact`: fold every unit worth a summary, oldest first, at least one, on an idle agent. */
  async compactNow(agent, signal, sourceCommandId) {
    signal.throwIfAborted()
    let entered = false
    try {
      return await agent.runMaintenance(async (agentSignal) => {
        entered = true
        const operationSignal = AbortSignal.any([agentSignal, signal])
        operationSignal.throwIfAborted()
        const session = agent.session
        const settings = this.settings
        const pressure = await readPressure(this.ctx, agent, operationSignal)
        const contextWindow = pressure?.usableWindow ?? undefined
        const lines = pressureLines({ contextWindow, settings, fold: settings.fold })
        const all = () => {
          const plan = this.planFor(agent, { contextWindow })
          return [...plan.units, ...plan.refoldGroups]
        }
        // A manual compact tries the worthwhile units first; with only small ones left it
        // still honours the request.
        const sizable = (units) => {
          const big = units.filter((unit) => unit.tokens >= ENGINE_MIN_FOLD_TOKENS)
          return big.length > 0 ? big : units
        }
        const manual = { owner: null, stability: 'selected-span', sourceCommandId, flush: async () => { await this.ctx.sessions.flush(session) } }
        const measure = () => this.#totalOf(session)
        const normal = await this.#foldUnits(agent, {
          trigger: 'manual',
          signal: operationSignal,
          measure,
          targetTokens: 0,
          minOne: true,
          candidates: sizable(all()),
          replan: () => sizable(all()),
          offered: () => this.planFor(agent, { contextWindow }).units,
          options: manual,
        })
        let { last } = normal
        const failed = [...normal.failed]
        if (last === null) {
          // Nothing under normal protection could fold: the retain window still
          // folds, so the request is honoured (ADR 0009).
          const retainOf = () => this.retainFor(agent, { contextWindow, level: 'share' })
          const units = () => retainOf()?.units ?? []
          const retain = await this.#foldUnits(agent, {
            trigger: 'manual',
            signal: operationSignal,
            measure,
            targetTokens: 0,
            minOne: true,
            candidates: units(),
            replan: units,
            offered: units,
            force: true,
            reach: false,
            planOf: retainOf,
            options: manual,
          })
          last = retain.last
          failed.push(...retain.failed)
        }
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
    // The caller named the range: it tiles its span already, as a forced fold does.
    const { result } = await this.fold(agent, unit, { signal, reach: false })
    return result
  }
}

/** The units the engine summarizes below the hard line: with pruning on, tool results are not summarized. */
function summarizableOf(units, settings) {
  return settings.fold?.pruneToolResults !== false ? units.filter((unit) => unit.kind !== 'tool-result') : units
}

export default TasklineEngine
