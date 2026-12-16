/**
 * Host half of dsh-taskline-core: settings, records, projection, task tools,
 * per-step task state, and the owner RPC the UI writes through.
 */
import { toolPairingBalancedAfter, toolPairingBalancedBefore } from '@deepseek-ai/dsh-compaction'
import { createUserMessage } from '@deepseek-ai/dsh-llm'

import { eventAt, messageText, turnOpening } from '../attribution/index.js'
import { isOpenStatus } from '../model/index.js'
import { estimateTokens } from '../recall/index.js'
import { appendEvent, buildTree, readEvents, readUndoneFolds, setSessionResolver, surfaceFor } from '../records.js'
import { foldTaskEvents } from '../model/index.js'
import { describeSidebarChanges } from './changes.js'
import { fill, onLocaleChange, publishLocale, setLocalePreference, texts, trackingInstructions } from './i18n.js'
import { lastStateRow, stateRowDue, taskStateText } from './state-text.js'
import { tasklineProjection } from '../projection/index.js'
import { measureCalibrated, readPressure, sessionPlan } from '../units/index.js'
import { TASKLINE_CHANNEL, handleTasklineRpc } from './rpc.js'
import { createTaskTools } from './tools.js'
import { setTimelineLive } from '../timeline/index.js'
import { ensureTimeline, timelinePresent } from './auto-enable.js'
import { publishSettings, readSettings, resolveConfig } from '../settings/index.js'
import { guardReason, guardViolations } from './timeline-guard.js'

export const name = 'taskline-core'
export const inject = ['tools', 'sessionProjections', 'loader', 'systemPrompt', 'agents']
export { Config } from '../settings/index.js'


export function apply(ctx, config) {
  publishSettings(ctx.fiber?.entry?.options?.config ?? config)
  // The DSH `locale` setting decides the host language unless it is `auto`, in
  // which case the language the client synced over RPC wins.
  const localePreference = () => {
    try {
      const entry = ctx.get('settings')?.describe({ redactSecrets: true }).find((item) => item.ns === 'locale')
      const value = entry?.value
      return typeof value === 'object' && value !== null && typeof value.preference === 'string' ? value.preference : 'auto'
    } catch {
      return 'auto'
    }
  }
  if (typeof ctx.systemPrompt?.section === 'function') {
    // Re-evaluated per request, so a language switch reaches the next turn.
    ctx.systemPrompt.section({
      name: 'taskline:tracking', order: 110, interpolate: false, text: () => {
        // The discipline section names tools only Timeline provides: while the
        // Timeline plugin is absent, the folding and recall instructions stand
        // on their own and the rules are not injected at all (ADR timeline).
        const present = timelinePresent(ctx)
        return trackingInstructions(localePreference(), { timeline: present })
      },
    })
  }
  // The adapter's abandoned-tree rule keys off the same probe: while Timeline
  // runs, its active tasks stay open however quiet the snapshots get.
  setTimelineLive(() => {
    return timelinePresent(ctx)
  })
  // The timeline discipline guard (ADR timeline): Timeline has no one-in-progress
  // rule, taskline adds it over the same hook Timeline uses to mask todo_write.
  // Silent when Timeline is absent (nothing to guard) or the setting is off.
  ctx.tools.guard?.((exec) => {
    if (exec?.name !== 'timeline_tasks' || resolveConfig(config).tasks.guard !== true) return undefined
    const timeline = ctx.get('timeline')
    if (!timelinePresent(ctx)) return undefined
    const agent = exec.agent
    if (agent === undefined || agent?.session === undefined) return undefined
    let tree
    try {
      const state = timeline.stateOf(agent.session)
      const trees = state?.view?.trees
      if (!Array.isArray(trees)) return undefined
      const treeId = exec.arguments?.tree ?? state.view.activeTreeId
      tree = trees.find((item) => item?.id === treeId) ?? trees.find((item) => item?.id === state.view.activeTreeId)
    } catch {
      // A Timeline that cannot answer its state right now is not ours to block on.
      return undefined
    }
    const patches = exec.arguments?.tasks
    if (tree === undefined || !Array.isArray(patches) || patches.length === 0) return undefined
    const violations = guardViolations(tree.tasks, patches)
    if (violations.length === 0) return undefined
    return {
      reason: guardReason(violations, texts(localePreference()).guard),
      info: { name: 'TasklineError', code: 'TASKLINE_TIMELINE_DISCIPLINE' },
    }
  })
  ctx.on('loader/volatile-update', () => {
    try {
      publishSettings(ctx.fiber?.entry?.options?.config ?? config)
    } catch {
      // An invalid in-flight edit keeps the last valid settings.
    }
  })
  setSessionResolver((session) => ctx.get('sessions')?.get?.(session?.id) ?? session)

  // Fold state is read against the surface model: what is on it now, and every
  // node that ever was, in surface order (step markers never reach the surface).
  const treeOf = (session) => buildTree(session)
  // A seeded session inherited its prefix from a fork: mark inherited open tasks once.
  const ensureForkMarked = (session) => {
    if (session?.header?.isSeeded !== true) return
    const events = readEvents(session)
    const ownFork = events.find((event) => event.op === 'fork')
    if (ownFork !== undefined) return
    const openIds = foldTaskEvents(events).order.filter((id) => isOpenStatus(treeOf(session).tasks.get(id).status))
    appendEvent(session, { op: 'fork', inheritedOpenIds: openIds })
  }

  // Per-session injection memory: up to which seq sidebar changes were already
  // announced, and the ones still waiting. What the model was last told is read
  // from the log itself (state-text.js `lastStateRow`).
  const injected = new Map()
  // Sidebar changes made while the model is idle open one automatic turn (merged
  // over a short window); while it runs, the next step's injection carries them.
  const pendingAnnounce = new Map()
  const announce = (session) => {
    const id = session.id
    // Without memory for this session yet, start after the last finished turn so
    // old history is not replayed into an automatic turn.
    const snapshot = session.snapshotEvents?.() ?? []
    const lastTurnEnd = Math.max(0, ...snapshot.filter((event) => event?.type === 'turn/end').map((event) => event.seq))
    const lines = describeSidebarChanges(readEvents(session), { since: injected.get(id)?.since ?? lastTurnEnd })
    if (lines.length === 0) return
    const pending = pendingAnnounce.get(id) ?? { lines: [], timer: undefined }
    pending.lines.push(...lines)
    if (pending.timer !== undefined) clearTimeout(pending.timer)
    pending.timer = setTimeout(() => {
      pendingAnnounce.delete(id)
      try {
        const agent = ctx.agents?.get?.(id)
        if (agent === undefined || agent.status !== 'idle') return
        const text = [texts(localePreference()).autoTurn, ...pending.lines.map((line) => `- ${line}`)].join('\n')
        const message = createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'taskline', form: 'notice', sections: [{ name: 'taskline-changes', text }] } })
        ctx.agents.withoutInitiator(() => agent.followup(message))
        // Delivered as this turn's message: the injection must not repeat them.
        const entry = injected.get(id)
        if (entry !== undefined) { entry.since = session.seq; entry.notes = [] }
        else injected.set(id, { since: session.seq, notes: [] })
      } catch {
        // Locked, compacting or unavailable: the next regular injection lists the changes.
      }
    }, 1500)
    pendingAnnounce.set(id, pending)
  }

  // A pause or continue the sidebar asked for reaches the model the way Timeline's
  // work controls do (ADR 0011): steering while it runs — handled after the current
  // step — and a turn of its own while it is idle. The model applies it at its
  // next safe checkpoint; a pause with nothing else to do ends the turn there.
  const deliver = (session, text) => {
    const agent = ctx.agents?.get?.(session.id)
    if (agent === undefined) return false
    const message = createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'taskline', form: 'notice', sections: [{ name: 'taskline-control', text }] } })
    ctx.agents.withoutInitiator(() => {
      if (agent.status === 'idle') agent.followup(message)
      else agent.steer(message)
    })
    return true
  }

  const meterScope = { tokenMeter: undefined, llm: undefined }
  ctx.inject(['tokenMeter', 'llm'], (scope) => {
    meterScope.tokenMeter = scope.tokenMeter
    meterScope.llm = scope.llm
  })

  const tokenNodesFor = (session) => {
    if (meterScope.tokenMeter !== undefined) {
      try {
        return measureCalibrated(meterScope.tokenMeter, session).nodes
      } catch {
        // fall through to the estimate below
      }
    }
    const nodes = []
    for (const seq of session.surface?.nodes ?? []) {
      const event = eventAt(session, seq)
      if (event === undefined) continue
      nodes.push({ seq, tokens: estimateTokens(messageText(event)) })
    }
    return nodes
  }

  const pressureOf = async (session) => {
    // Without the host's meters (or when they cannot measure): the text
    // estimates as they are, and no window to put them against.
    const unmeasured = () => ({ totalTokens: tokenNodesFor(session).reduce((total, node) => total + (node.tokens ?? 0), 0), contextWindow: null, usableWindow: null, ratio: null })
    if (meterScope.tokenMeter === undefined || meterScope.llm === undefined) return unmeasured()
    const pressure = await readPressure(meterScope, session)
    return pressure === null ? unmeasured() : pressure
  }

  // The one plan every fold is planned against: task_read lists it, compress
  // validates against it and the engine's nudge names its units, so a unit the
  // nudge recommends is a unit compress accepts (200k benchmark r34: two of the
  // four recommended units came back `not foldable now`). The engine's own plan
  // for its folds is computed from the same inputs: DSH's pairing checks read
  // `session.eventAt`, which answers undefined for log segments a replayed
  // session has not loaded, so they get the snapshot's lookup.
  const pairingOf = (session) => ({ surface: session.surface, eventAt: (seq) => eventAt(session, seq) })
  const planOf = (session, tree, options = {}) => sessionPlan({
    session,
    tree,
    tokenNodes: tokenNodesFor(session),
    settings: readSettings(),
    isBalancedBefore: (session, seq) => {
      try {
        return toolPairingBalancedBefore(pairingOf(session), seq)
      } catch {
        return true
      }
    },
    isBalancedAfter: (seq) => {
      try {
        return toolPairingBalancedAfter(pairingOf(session), seq)
      } catch {
        return true
      }
    },
    contextWindow: options.contextWindow,
  })

  const deps = {
    settingsOf: readSettings,
    // The sidebar's degraded-mode line reads the same probe the prompt section uses.
    timelinePresent: () => timelinePresent(ctx),
    planOf,
    pressureOf,
    markFork: ensureForkMarked,
    announce,
    deliver,
    publishLocale,
    // Tool-pair balance: a split or claim boundary must fall on a tool-pair edge
    // so the resulting unit can be replaced without tearing a call from its result.
    isBalancedBefore: (session, seq) => {
      try {
        return toolPairingBalancedBefore(pairingOf(session), seq)
      } catch {
        return true
      }
    },
    isBalancedAfter: (session, seq) => {
      try {
        return toolPairingBalancedAfter(pairingOf(session), seq)
      } catch {
        return true
      }
    },
      // The engine half of CCR (store-on-arrival) published on a global symbol, like
      // the summarizer: a task over the ceiling stores its largest results before a
      // close or a split is validated (review #104). Absent = no shrink pass.
    shrinkUnit: (session, taskId, limit) => {
      const shrink = globalThis[Symbol.for('dsh-taskline.shrinkUnit')]
      if (typeof shrink !== 'function') return { replaced: 0, reason: 'the engine half is not loaded, so nothing can be stored' }
      try {
        const done = shrink(session, taskId, limit)
        // The engine answers `{ replaced, fromChars, toChars }` or null; a bare
        // number is how it answered before the callers showed it.
        if (typeof done === 'number') return done > 0 ? { replaced: done, fromChars: null, toChars: null } : { replaced: 0, reason: 'nothing was stored' }
        return done ?? { replaced: 0, reason: 'nothing was stored (already stored, or no large tool result to replace)' }
      } catch (error) {
        return { replaced: 0, reason: `the store pass failed: ${error?.message ?? error}` }
      }
    },
  }
  // Tool descriptions are strings fixed at registration: re-register on language change.
  let disposeTools = []
  const registerTools = () => {
    for (const dispose of disposeTools) { try { dispose() } catch { /* already gone */ } }
    disposeTools = createTaskTools({ ...deps, timeline: () => timelinePresent(ctx) }).map((tool) => ctx.tools.register(tool))
  }
  registerTools()
  ctx.effect(() => onLocaleChange(() => { registerTools() }), 'taskline: localized tools')
  ctx.sessionProjections.register(tasklineProjection())


  // A forked child opens with an inherited-prefix marker: mark its inherited open
  // tasks right away, so the tree shows the chip before the first turn.
  ctx.on('session/event', (session, event) => {
    if (event?.type !== 'session/end-seed' || event.data?.inherited !== true) return
    try {
      ensureForkMarked(session)
    } catch {
      // the pre-step and RPC hooks retry the mark
    }
  })
  // Task state rides exactly like time-context: a pre-step decision message, so at
  // step 1 it sits right after the user's message — before the model's first
  // call — and is never appended to the surface by us; the harness records it
  // as this step's injection row. The text is recomputed from the log each step.
  ctx.on('agent/pre-step', async (payload, next) => {
    const agent = payload?.agent
    const decision = await next()
    if (agent === undefined || decision?.kind === 'reject' || payload?.signal?.aborted) return decision
    try {
      ensureForkMarked(agent.session)
      const session = agent.session
      const events = readEvents(session)
      const tree = foldTaskEvents(events)
      // A session that predates the plugin has finished turns but no task records.
      const legacy = tree.order.length === 0 && (session.snapshotEvents?.() ?? []).some((event) => event?.type === 'turn/end')
      // The row goes in when the session opens and at the step the state the model
      // can still see has moved — the way the harness admits its runtime context
      // (state-text.js `stateRowDue`; `state.everyTurn` asks for one at every turn's
      // opening too). Session objects are not stable across turns, so what was
      // announced is read from the log itself: the last row on the surface.
      let entry = injected.get(session.id)
      if (entry === undefined) {
        // Changes since the previous turn ended (edits made while idle count; older
        // history does not), or since this turn started for a session's first turn.
        const snapshot = session.snapshotEvents?.() ?? []
        const lastTurnEnd = Math.max(0, ...snapshot.filter((event) => event?.type === 'turn/end').map((event) => event.seq))
        const turnStart = Math.max(0, ...snapshot.filter((event) => event?.type === 'turn/start').map((event) => event.seq))
        entry = { since: lastTurnEnd > 0 ? lastTurnEnd : turnStart, notes: [] }
        injected.set(session.id, entry)
      }
      const fresh = describeSidebarChanges(events, { since: entry.since })
      if (fresh.length > 0) {
        entry.notes.push(...fresh)
        entry.since = session.seq
      }
      const t = texts(localePreference())
      const hidden = readUndoneFolds(session)
      // Degraded mode is part of the base: with it in, the text stays stable
      // across steps and the row is not re-injected on every turn (review #77).
      const timeline = timelinePresent(ctx)
      const base = taskStateText(tree, { legacy, notes: [], hidden, t, timeline })
      // What the model can still see: the last row on the surface carries its state
      // text without the notes; a row a fold took off the surface reads as none.
      const surface = surfaceFor(session).nodes
      const last = lastStateRow(session.snapshotEvents?.() ?? [], (seq) => surface.includes(seq))
      if (!stateRowDue({ opening: turnOpening(session), changed: base !== last?.base, notes: entry.notes, everyTurn: readSettings().state.everyTurn === true })) return decision
      const text = taskStateText(tree, { legacy, notes: entry.notes, hidden, t, timeline })
      entry.notes = []
      return {
        ...decision,
        messages: [
          ...decision.messages,
          createUserMessage({
            content: [{ type: 'text', text }],
            source: { kind: 'taskline', form: 'snapshot', state: base, sections: [{ name: 'taskline-state', text }] },
          }),
        ],
      }
    } catch {
      // State is advisory; an unreadable tree yields no row rather than a failed step.
      return decision
    }
  }, { prepend: true })

  // One-shot auto-enable of the Timeline bundle (ADR timeline §6.6). A timer
  // callback has left any AsyncLocalStorage transaction context, so the
  // plugin-manager call queues on the HMR queue instead of nesting into the
  // startup merge's own transaction. Result only logged: availability is
  // re-probed per use, an enabled-but-not-yet-loaded layer must not count as
  // present, and a failed attempt just leaves degraded mode standing.
  if (readSettings().tasks.autoEnableTimeline !== false) {
    setTimeout(() => {
      void ensureTimeline(ctx, {
        attempted: readSettings().tasks.autoEnableTimeline !== true,
        mark: () => ctx.get('settings')?.mutate('taskline', [{ op: 'set', path: ['tasks', 'autoEnableTimeline'], value: false }]),
        log: (level, message) => ctx.logger?.[level]?.(message),
      }).catch(() => { })
    }, 0)
  }
  ctx.provide('taskline', {
    treeOf,
    appendEvent,
    planOf,
    pressureOf,
    // The calibrated measurement itself (core units/pricing.js): the compress
    // precheck sizes a summary with the factor the list prices its unit by.
    measureOf: (session) => measureCalibrated(meterScope.tokenMeter, session),
    tokenNodesFor,
  })

  ctx.inject(['connection', 'sessions', 'webServer'], (scope) => {
    scope.connection.rpc.handle(TASKLINE_CHANNEL, handleTasklineRpc({ scope, ...deps }))
  })
}

