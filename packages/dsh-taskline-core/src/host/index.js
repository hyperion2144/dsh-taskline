/**
 * Host half of dsh-taskline-core: settings, records, projection, task tools,
 * per-step task state, and the owner RPC the UI writes through.
 */
import { toolPairingBalancedAfter, toolPairingBalancedBefore } from '@deepseek-ai/dsh-compaction'
import { createUserMessage } from '@deepseek-ai/dsh-llm'

import { eventAt, messageText } from '../attribution/index.js'
import { isOpenStatus } from '../model/index.js'
import { estimateTokens } from '../recall/index.js'
import { appendEvent, readEvents, readUndoneFolds, setSessionResolver } from '../records.js'
import { foldTaskEvents } from '../model/index.js'
import { describeSidebarChanges } from './changes.js'
import { fill, onLocaleChange, publishLocale, setLocalePreference, texts } from './i18n.js'
import { taskStateText } from './state-text.js'
import { tasklineProjection } from '../projection/index.js'
import { publishSettings, readSettings } from '../settings/index.js'
import { sessionPlan } from '../units/index.js'
import { TASKLINE_CHANNEL, handleTasklineRpc } from './rpc.js'
import { createTaskTools } from './tools.js'

export const name = 'taskline-core'
export const inject = ['tools', 'sessionProjections', 'loader', 'systemPrompt', 'agents']
export { Config } from '../settings/index.js'

/** Task state text injected before each step (open tasks, or the latest closed ones). */
/** The standing instructions in the current language: tracking rules, the shared summary spec, how to read and recall. */
export function trackingInstructions(preference) {
  const t = texts(preference)
  return `${t.tracking}\n${t.ghostTask}\n${t.summarySpec.long}\n\n${t.trackingTail}`
}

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
    ctx.systemPrompt.section({ name: 'taskline:tracking', order: 110, interpolate: false, text: () => trackingInstructions(localePreference()) })
  }
  ctx.on('loader/volatile-update', () => {
    try {
      publishSettings(ctx.fiber?.entry?.options?.config ?? config)
    } catch {
      // An invalid in-flight edit keeps the last valid settings.
    }
  })
  setSessionResolver((session) => ctx.get('sessions')?.get?.(session?.id) ?? session)

  const treeOf = (session) => foldTaskEvents(readEvents(session))
  // A seeded session inherited its prefix from a fork: mark inherited open tasks once.
  const ensureForkMarked = (session) => {
    if (session?.header?.isSeeded !== true) return
    const events = readEvents(session)
    const ownFork = events.find((event) => event.op === 'fork')
    if (ownFork !== undefined) return
    const openIds = foldTaskEvents(events).order.filter((id) => isOpenStatus(treeOf(session).tasks.get(id).status))
    appendEvent(session, { op: 'fork', inheritedOpenIds: openIds })
  }

  // Per-session injection memory: which turn, the text last injected, and up to
  // which seq sidebar changes were already announced.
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
        if (entry !== undefined) entry.since = session.seq
        else injected.set(id, { turn: null, since: session.seq, notes: [], text: undefined })
      } catch {
        // Locked, compacting or unavailable: the next regular injection lists the changes.
      }
    }, 1500)
    pendingAnnounce.set(id, pending)
  }

  const meterScope = { tokenMeter: undefined, llm: undefined }
  ctx.inject(['tokenMeter', 'llm'], (scope) => {
    meterScope.tokenMeter = scope.tokenMeter
    meterScope.llm = scope.llm
  })

  const tokenNodesFor = (session) => {
    if (meterScope.tokenMeter !== undefined) {
      try {
        return meterScope.tokenMeter.measure(session, session.requestHeader?.()).nodes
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
    const header = typeof session.requestHeader === 'function' ? session.requestHeader() : undefined
    const target = header?.config ?? null
    const nodes = tokenNodesFor(session)
    const totalTokens = meterScope.tokenMeter !== undefined
      ? (() => {
        try {
          return meterScope.tokenMeter.measure(session, header).totalTokens
        } catch {
          return nodes.reduce((total, node) => total + (node.tokens ?? 0), 0)
        }
      })()
      : nodes.reduce((total, node) => total + (node.tokens ?? 0), 0)
    let contextWindow = null
    if (target !== null && meterScope.llm !== undefined) {
      try {
        const info = await meterScope.llm.resolveModelInfo(target.provider, target.model)
        contextWindow = info?.context?.contextWindow ?? null
      } catch {
        contextWindow = null
      }
    }
    return { totalTokens, contextWindow, ratio: contextWindow === null ? null : totalTokens / contextWindow }
  }

  const planOf = (session, tree) => sessionPlan({
    session,
    tree,
    tokenNodes: tokenNodesFor(session),
    settings: readSettings(),
    isBalancedBefore: (seq) => {
      try {
        return toolPairingBalancedBefore(session, seq)
      } catch {
        return true
      }
    },
    isBalancedAfter: (seq) => {
      try {
        return toolPairingBalancedAfter(session, seq)
      } catch {
        return true
      }
    },
  })

  const deps = { settingsOf: readSettings, planOf, pressureOf, markFork: ensureForkMarked, announce, publishLocale }
  // Tool descriptions are strings fixed at registration: re-register on language change.
  let disposeTools = []
  const registerTools = () => {
    for (const dispose of disposeTools) { try { dispose() } catch { /* already gone */ } }
    disposeTools = createTaskTools(deps).map((tool) => ctx.tools.register(tool))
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
    if (!readSettings().state.enabled) return decision
    try {
      ensureForkMarked(agent.session)
      const session = agent.session
      const events = readEvents(session)
      const tree = foldTaskEvents(events)
      // A session that predates the plugin has finished turns but no task records.
      const legacy = tree.order.length === 0 && (session.snapshotEvents?.() ?? []).some((event) => event?.type === 'turn/end')
      // Once per turn, and again only when the text changes; sidebar changes count
      // as a change and stay listed for the rest of the turn.
      // Session objects are not stable across turns, so the memory is keyed by id.
      let entry = injected.get(session.id)
      if (entry === undefined || entry.turn !== payload?.turn) {
        // Changes since the previous turn ended (edits made while idle count; older
        // history does not), or since this turn started for a session's first turn.
        const snapshot = session.snapshotEvents?.() ?? []
        const lastTurnEnd = Math.max(0, ...snapshot.filter((event) => event?.type === 'turn/end').map((event) => event.seq))
        const turnStart = Math.max(0, ...snapshot.filter((event) => event?.type === 'turn/start').map((event) => event.seq))
        entry = { turn: payload?.turn, since: entry?.since ?? (lastTurnEnd > 0 ? lastTurnEnd : turnStart), notes: [], text: undefined }
        injected.set(session.id, entry)
      }
      const fresh = describeSidebarChanges(events, { since: entry.since })
      if (fresh.length > 0) {
        entry.notes.push(...fresh)
        entry.since = session.seq
      }
      const text = taskStateText(tree, { legacy, notes: entry.notes, hidden: readUndoneFolds(session), t: texts(localePreference()) })
      if (payload?.step !== 1 && text === entry.text) return decision
      entry.text = text
      return {
        ...decision,
        messages: [
          ...decision.messages,
          createUserMessage({
            content: [{ type: 'text', text }],
            source: { kind: 'taskline', form: 'snapshot', sections: [{ name: 'taskline-state', text }] },
          }),
        ],
      }
    } catch {
      // State is advisory; an unreadable tree yields no row rather than a failed step.
      return decision
    }
  }, { prepend: true })

  ctx.provide('taskline', {
    treeOf,
    appendEvent,
    planOf,
    pressureOf,
    tokenNodesFor,
  })

  ctx.inject(['connection', 'sessions', 'webServer'], (scope) => {
    scope.connection.rpc.handle(TASKLINE_CHANNEL, handleTasklineRpc({ scope, ...deps }))
  })
}

