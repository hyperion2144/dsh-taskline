import test from 'node:test'
import assert from 'node:assert/strict'

import { countEngineRows, renameEngines } from '../src/host/hook.js'
import { appendNudge, nudgeState, t1StallOf } from '../src/nudge/state.js'
import { decideNudge, foldOldest, groupRuns, reachWindow, takeBatch, uncoveredTaskStarts } from '../src/policy/decide.js'
import { engineFoldable, rememberUnfoldable, spanKey } from '../src/policy/unfoldable.js'
import { recordOf, unitOf } from '../src/host/units.js'
import { foldTaskEvents } from 'dsh-taskline-core/model'
import { pressureLines, recommendUnits } from 'dsh-taskline-core/units'
import { estimateTokens } from 'dsh-taskline-core/recall'
import { compactSurfaceRegion } from '../src/transaction/region.js'
import { sectionBody, sectionSize, splitSections, summarizeWithSpec, summarizationInstruction, worthwhileOf } from '../src/fold/summarizer.js'
import { partitionRuns } from '../src/fold/runs.js'

const settings = { pressure: { nudgeGrowthTokens: 0, hardRatio: 0.85, nudgeWaitTurns: 3, autoFold: true } }

test('the rename hook swaps the stock engine inside nested preset rows', () => {
  const rows = [
    { id: 'preset', name: '@deepseek-ai/dsh-agent-preset', plugins: [] },
    { id: 'compaction', name: 'cordis:group', group: true, config: [{ id: 'compaction-basic', name: '@deepseek-ai/dsh-compaction-basic' }, { id: 'command-compact', name: '@deepseek-ai/dsh-command-compact' }] },
    { id: 'other', name: 'x' },
  ]
  const renamed = renameEngines(rows)
  assert.equal(renamed[1].config[0].name, 'dsh-taskline-engine')
  assert.equal(renamed[1].config[1].name, '@deepseek-ai/dsh-command-compact')
  assert.equal(rows[1].config[0].name, '@deepseek-ai/dsh-compaction-basic')
  assert.equal(countEngineRows(rows), 1)
  assert.equal(countEngineRows(renamed), 0)
})

test('decideNudge: the growth gate names tier 1, the bands bypass it, the count triggers distill, and a nudge in context keeps quiet', () => {
  const lines = pressureLines({ contextWindow: 1_000_000 })
  const base = { lines, settings: { compress: { tiers: true, tier2Trigger: 1000, tier3Trigger: 2000, maxEstimateHoldRounds: 2 } }, usage: 0.72, growth: 30_000 }
  const masses = (t1, t2 = 0, t3 = 0, counts = { 1: 0, 2: 0 }) => ({ t1, t2, t3, counts })
  const call = (over = {}) => decideNudge({ ...base, masses: masses(60_000), ...over })
  // Below the growth floor: quiet.
  assert.equal(call({ growth: 10_000 }), null)
  // A step of growth with tier-1 mass worth folding: tier 1.
  assert.equal(call().tier, 1)
  // A nudge still unanswered: small growth (under one 50k step) stays quiet.
  assert.equal(call({ nudgeShown: true, lastNudge: { major: 3, tier: 1, totalTokens: 500_000, pendingT1: 10_000, count: 1 } }), null)
  // A reminder left by another major (0.2.x on an upgraded session) is treated as handled: the current version re-judges at once.
  assert.equal(call({ nudgeShown: true, lastNudge: { tier: 1, totalTokens: 500_000 } }).tier, 1)
  assert.equal(call({ usage: 0.55, nudgeShown: true, lastNudge: { major: 3, tier: 1, totalTokens: 500_000, pendingT1: 10_000, count: 1 } }), null)
  // The context grew a whole growth step (50k) since that nudge: one reminder
  // goes out again with the current picture.
  assert.equal(call({ usage: 0.75, growth: 50_000, nudgeShown: true, lastNudge: { major: 3, tier: 1, totalTokens: 500_000, pendingT1: 10_000, count: 1 } }).tier, 1)
  // Newly entering the pressure band speaks again; an outstanding distillation
  // nudge stays quiet below the bands without touching `tiers` before its
  // declaration (review #114).
  assert.equal(call({ usage: 0.8, masses: masses(10_000, 90_000), nudgeShown: true, lastNudge: { major: 3, tier: 1, totalTokens: 500_000, pendingT1: 10_000, count: 1 } }).tier, 2)
  assert.equal(call({ nudgeShown: true, lastNudge: { major: 3, tier: 2, totalTokens: 500_000, pendingTier: 10_000, count: 1 } }), null)
  // Review #116: the re-send baseline is the nudge's low-water level, not the
  // total when it was sent. The arithmetic of the report: a nudge at 388k, a
  // fold down to 244k, then growth. The space the fold freed has to fill
  // before another reminder — measured from the low point.
  const afterFold = { major: 3, tier: 1, totalTokens: 788_106, pendingT1: 10_000, count: 1 }
  const at = (totalTokens, growth) => call({ usage: totalTokens / 1_000_000, growth, nudgeShown: true, lastNudge: afterFold })
  // 644k + 30k = 674k: growth 30k, still 114k under the nudge's own total.
  assert.equal(at(674_000, 30_000), null)
  // 644k + 50k = 694k: a whole step of growth past the low point speaks again,
  // although the context is still 94k below where the nudge was sent.
  assert.equal(at(694_000, 50_000)?.tier, 1)
  // The pressure band bypasses the growth gate; the best-mass tier wins; the
  // emergency voice rides the emergency share.
  const band = call({ usage: 0.8, masses: masses(10_000, 90_000) })
  assert.equal(band.tier, 2)
  assert.equal(band.emergency, false)
  assert.equal(call({ usage: 0.96, masses: masses(10_000, 90_000) }).emergency, true)
  // Below the minimum benefit the band stays quiet.
  assert.equal(call({ usage: 0.8, masses: masses(9_000, 3_000) }), null)
  // The phantom-pressure guard defers the band while the meter is estimate-grade,
  // at most maxEstimateHoldRounds steps.
  assert.equal(call({ usage: 0.8, masses: masses(10_000, 90_000), estimateStreak: 1 }), null)
  assert.equal(call({ usage: 0.8, masses: masses(10_000, 90_000), estimateStreak: 3 }).tier, 2)
  // The escalation band points at a distillation tier holding half the tier-1 threshold.
  const escalation = call({ usage: 0.72, masses: masses(10_000, 26_000) })
  assert.equal(escalation.tier, 2)
  assert.equal(escalation.escalation, true)
  // The count trigger distills without any usage.
  assert.equal(call({ masses: masses(10_000, 0, 0, { 1: 1000 }) }).tier, 2)
  // Tier 1 proven not to drain: a qualified distillation tier fires ahead of it.
  assert.equal(call({ t1Stalled: true, masses: masses(500_000, 76_000, 0) }).tier, 2)
})

test('foldOldest stops at the target, folds at least one when asked, and skips failures', async () => {
  const candidates = ['a', 'b', 'c'].map((id) => ({ id }))
  const calls = []
  let total = 100
  const measure = () => total
  // The three have no token count, so one batch takes them all: a batch that
  // fails is retried unit by unit.
  const foldUnit = async (unitOrBatch) => {
    if (!Array.isArray(unitOrBatch) && unitOrBatch.id === 'b') throw new Error('boom')
    if (Array.isArray(unitOrBatch)) throw new Error('batch boom')
    total -= 30
    return { result: { unit: unitOrBatch.id } }
  }
  const run = await foldOldest({ candidates, measure, targetTokens: 50, minOne: false, foldUnit })
  // a, b, c share one batch, which fails; the units are then tried one by one:
  // a folds, b fails on its own, c folds (the total is still above the target).
  assert.deepEqual(run.folded.map((entry) => entry.unit.id), ['a', 'c'])
  assert.deepEqual(run.failed.map((entry) => entry.unit.id), ['b'])
  assert.equal(run.last.unit, 'c')
  // Above the target with nothing folded yet, a batch that folds ends the batch:
  // a, b, c fold together in one call.
  const together = await foldOldest({ candidates, measure: () => 100, targetTokens: -1, minOne: false, foldUnit: async (entry) => { calls.push(Array.isArray(entry) ? entry.map((x) => x.id).join('+') : entry.id); return { result: { unit: entry.id } } } })
  assert.deepEqual(calls, ['a+b+c'])
  assert.deepEqual(together.folded.map((entry) => entry.batch.map((unit) => unit.id)), [['a', 'b', 'c']])

  total = 10
  const one = await foldOldest({ candidates, measure, targetTokens: 50, minOne: true, foldUnit })
  assert.deepEqual(one.folded.map((entry) => entry.unit.id), ['a'])

  total = 10
  const none = await foldOldest({ candidates, measure, targetTokens: 50, minOne: false, foldUnit })
  assert.equal(none.folded.length, 0)
  assert.equal(none.last, null)
})

test('a batch none of whose units is smaller is not retried unit by unit: every unit is recorded once', async () => {
  const notSmaller = Object.assign(new Error('not smaller'), { code: 'NOT_SMALLER' })
  const calls = []
  const run = await foldOldest({
    candidates: [{ id: 'a', fromSeq: 1, toSeq: 3 }, { id: 'b', fromSeq: 4, toSeq: 6 }],
    measure: () => 100,
    targetTokens: 50,
    minOne: false,
    foldUnit: async (entry) => {
      calls.push(Array.isArray(entry) ? entry.map((unit) => unit.id).join('+') : entry.id)
      throw notSmaller
    },
  })
  // Each unit was judged inside the batch: writing it again alone would only cost another summary.
  assert.deepEqual(calls, ['a+b'])
  assert.deepEqual(run.failed.map((entry) => entry.unit.id), ['a', 'b'])
  assert.ok(run.failed.every((entry) => entry.error === notSmaller))
  assert.equal(run.folded.length, 0)
})

test('the engine does not write again a span it found not smaller, until the span moves', () => {
  const a = { id: 't-1', fromSeq: 8, toSeq: 12, tokens: 2400 }
  const b = { id: 't-2', fromSeq: 40, toSeq: 60, tokens: 5000 }
  const small = { id: 'gap-7', fromSeq: 7, toSeq: 9, tokens: 300 }
  const unfoldable = new Set()
  assert.deepEqual(engineFoldable([a, b, small], 1200, unfoldable), [a, b])
  // Left out of a landed batch; a failure of another kind is not remembered.
  rememberUnfoldable(unfoldable, [{ batch: [a, b], outcome: { excluded: [{ unitId: 't-1' }] } }], [{ unit: b, error: { code: 'E_OTHER' } }])
  assert.deepEqual([...unfoldable], [spanKey(a)])
  rememberUnfoldable(unfoldable, [], [{ unit: b, error: { code: 'NOT_SMALLER' } }])
  assert.deepEqual(engineFoldable([a, b, small], 1200, unfoldable), [])
  // The unit grew out of the protected window: its span moved, so it is tried again.
  const grown = { ...a, toSeq: 27 }
  assert.deepEqual(engineFoldable([grown], 1200, unfoldable), [grown])
  // Bounded: past the limit the oldest spans go first.
  for (let index = 0; index < 400; index += 1) rememberUnfoldable(unfoldable, [], [{ unit: { id: `u${index}`, fromSeq: index, toSeq: index }, error: { code: 'NOT_SMALLER' } }])
  assert.equal(unfoldable.size, 200)
  assert.equal(unfoldable.has(spanKey(b)), false)
  assert.equal(unfoldable.has('u399@399..399'), true)
})

test('a span found not smaller is not remembered for good: after three findings it is measured again (A7)', () => {
  const unit = { id: 't-7', fromSeq: 40, toSeq: 44, tokens: 5000 }
  const set = new Set()
  const counts = new Map()
  const notSmaller = [{ unit, error: { code: 'NOT_SMALLER' } }]
  rememberUnfoldable(set, [], notSmaller, counts)
  rememberUnfoldable(set, [], notSmaller, counts)
  // Two findings: still left out of the engine's candidates.
  assert.deepEqual(engineFoldable([unit], 1200, set), [])
  // The third: the memory is released, so the next pass tries the span again.
  rememberUnfoldable(set, [], notSmaller, counts)
  assert.deepEqual(engineFoldable([unit], 1200, set), [unit])
  assert.equal(counts.has(spanKey(unit)), false)
  // A later finding starts the count over (one), not from the released state.
  rememberUnfoldable(set, [], notSmaller, counts)
  assert.deepEqual(engineFoldable([unit], 1200, set), [])
})

test('a nudge stays active until a fold lands after it; turns are counted from the log; growth is measured from the lowest level since it', () => {
  const session = { snapshotEvents: () => [{ type: 'turn/end', seq: 5 }, { type: 'turn/end', seq: 9 }] }
  const tree = { nudges: [{ pressure: 0.7, atSeq: 3, totalTokens: 70_000 }], folds: [] }
  assert.deepEqual(nudgeState(tree, session), { active: true, handled: false, atSeq: 3, levelAfter: 70_000 })
  // The level read now is lower than the nudge's: growth counts from it.
  assert.equal(nudgeState(tree, session, 66_000).levelAfter, 66_000)
  // After a fold the provider counted the next request at 64,500: growth counts
  // from there, as billion-context keeps its references as low-water marks. A
  // later, larger request does not raise it.
  const afterFold = { snapshotEvents: () => [...session.snapshotEvents(), { type: 'assistant/message', seq: 7, data: { usage: { inputTokens: 500, cacheReadTokens: 64_000 } } }, { type: 'assistant/message', seq: 10, data: { usage: { inputTokens: 900, cacheReadTokens: 70_000 } } }] }
  const handled = { nudges: [{ pressure: 0.7, atSeq: 3, totalTokens: 70_000 }], folds: [{ atSeq: 6, tokens: 4000 }] }
  assert.deepEqual(nudgeState(handled, afterFold), { active: false, handled: true, atSeq: 3, levelAfter: 64_500 })
  // A request from before the nudge does not count.
  const earlier = { nudges: [{ pressure: 0.7, atSeq: 8, totalTokens: 70_000 }], folds: [] }
  assert.equal(nudgeState(earlier, afterFold).levelAfter, 70_000)
  // A record from before the level was kept: growth counts from the session's start.
  assert.equal(nudgeState({ nudges: [{ pressure: 0.7, atSeq: 3 }], folds: [] }, session).levelAfter, 0)
  assert.equal(nudgeState({ nudges: [], folds: [] }, session).active, false)
  // The row itself still on the surface keeps the nudge live even though a fold
  // landed after it elsewhere (the row stays visible to the model).
  const withSurface = { snapshotEvents: () => [], surface: { nodes: [3, 11] } }
  assert.equal(nudgeState({ nudges: [{ pressure: 0.7, atSeq: 3, totalTokens: 70_000 }], folds: [{ atSeq: 6, tokens: 4000 }] }, withSurface).active, true)
  // Once the row is folded away the nudge is answered and may re-arm later.
  assert.equal(nudgeState({ nudges: [{ pressure: 0.7, atSeq: 3, totalTokens: 70_000 }], folds: [] }, { snapshotEvents: () => [], surface: { nodes: [11] } }).active, false)
  // An explicit defer answers the nudge. It is a folded record on the tree
  // (`tree.defers`): the engine writes it through core's own vocabulary, so
  // whether it counts no longer depends on scanning the raw log for a
  // shape only the writer knows (#115).
  const nudge = { pressure: 0.7, atSeq: 3, totalTokens: 70_000 }
  const deferredTree = { nudges: [nudge], defers: [{ atSeq: 4, reason: 'x' }], folds: [] }
  assert.equal(nudgeState(deferredTree, session).active, false)
  // A defer from BEFORE the nudge does not answer it.
  assert.equal(nudgeState({ nudges: [{ ...nudge, atSeq: 5 }], defers: [{ atSeq: 4, reason: 'x' }], folds: [] }, session).active, true)
})


test('a nudge row records the seq of the row it appended, so later passes can find it on the surface', () => {
  const session = fakeSession({ count: 3 })
  const record = appendNudge(session, 'fold the closed tasks and gaps', { ratio: 0.5, totalTokens: 1000 })
  // atSeq IS the appended row's own seq — the de-dupe and any later pass can find
  // the row on the surface or in the log by it.
  const row = session.eventAt(record.atSeq)
  assert.equal(row?.type, 'user/message')
  assert.match(row?.data?.content?.[0]?.text, /fold the closed tasks and gaps/)
})

class FakeManualCompactionError extends Error {
  constructor(code, message, options) {
    super(message, options)
    this.name = 'ManualCompactionError'
    this.code = code
  }
}

const platform = {
  ManualCompactionError: FakeManualCompactionError,
  compactCheckpointSource: (compactionId, sourceCommandId) => ({ kind: 'compact-checkpoint', compactionId, ...(sourceCommandId === undefined ? {} : { sourceCommandId }) }),
  checkpointSource: (compactionId, sourceCommandId, tier) => ({ kind: 'compact-checkpoint', compactionId, ...(sourceCommandId === undefined ? {} : { sourceCommandId }), ...(tier !== undefined && tier > 1 ? { tier } : {}) }),
  toolPairingBalancedBefore: () => true,
  toolPairingBalancedAfter: () => true,
  createUserMessage: ({ content, source }) => ({ id: `m-${Math.random()}`, role: 'user', content, source }),
  errorChain: (error) => ({ message: String(error?.message ?? error) }),
}

/** A session with a system head, `count` text nodes, and an open (or closed) turn. */
function fakeSession({ count = 5, tokens = 500, openTurn = 1 }) {
  const events = new Map()
  let seq = 0
  const log = (type, data, extra = {}) => {
    const event = { seq, type, data, ...extra }
    events.set(seq, event)
    seq += 1
    return event
  }
  const surface = { nodes: [] }
  if (openTurn !== null) log('turn/start', { turn: openTurn })
  for (let index = 0; index < count; index += 1) {
    const isHead = index === 0
    const event = isHead
      ? log('system/message', { role: 'system', content: [{ type: 'text', text: 'sys' }] })
      : log(index % 2 === 0 ? 'user/message' : 'assistant/message', index % 2 === 0
        ? { id: `u${index}`, role: 'user', content: [{ type: 'text', text: 'x'.repeat(tokens) }], source: { kind: 'user' } }
        : { message: { id: `a${index}`, role: 'assistant', content: [{ type: 'text', text: 'y'.repeat(tokens) }] } })
    surface.nodes.push(event.seq)
  }
  const session = {
    surface,
    get seq() {
      return seq
    },
    eventAt: (wanted) => events.get(wanted),
    snapshotEvents: () => [...events.values()],
    requestHeader: () => ({ config: { provider: 'p', model: 'm' } }),
    deriveEventMessage: (event) => event.data?.message ?? event.data,
    append(type, data, options) {
      const event = log(type, data, options)
      if (options?.surfaceOp?.op === 'replace') {
        const { startSeq, endSeq } = options.surfaceOp
        const from = surface.nodes.indexOf(startSeq)
        const to = surface.nodes.indexOf(endSeq)
        surface.nodes.splice(from, to - from + 1, event.seq)
      }
      return event
    },
  }
  return session
}

const meterFor = (tokens) => ({
  measure: (session) => ({
    nodes: session.surface.nodes.map((seq) => ({ seq, tokens, heuristicTokens: tokens })),
    totalTokens: session.surface.nodes.length * tokens,
  }),
  estimateMessage: (message) => estimateTokens(message.content.map((block) => block.text).join('\n')),
})

test('the transaction writes start → summary → replace → end and swaps the span for one checkpoint', async () => {
  const session = fakeSession({ count: 6, tokens: 500 })
  const deps = {
    platform,
    meter: meterFor(500),
    summarize: async () => ({ summary: [{ type: 'text', text: 'S'.repeat(200) }], provider: 'p', model: 'm' }),
    recover: () => false,
  }
  const result = await compactSurfaceRegion(deps, session, 2, 4, {}, { owner: 'current-turn', stability: 'whole-surface' })
  const types = session.snapshotEvents().map((event) => event.type)
  assert.deepEqual(types.slice(-4), ['compaction/start', 'compaction/summary', 'user/message', 'compaction/end'])
  const checkpoint = session.snapshotEvents().at(-2)
  assert.equal(checkpoint.sourceEventSeqs.length, 2 + 3)
  assert.equal(checkpoint.data.source.kind, 'compact-checkpoint')
  assert.deepEqual(session.surface.nodes, [1, 2, 3, 4, 5, 6].slice(0, 1).concat([checkpoint.seq]).concat([5, 6]))
  assert.equal(result.shadowedTokenCount, 1500)
  assert.equal(result.compactionId, checkpoint.data.source.compactionId)
})

test('an idle manual transaction refuses an open turn; a summary larger than its span still replaces it', async () => {
  const open = fakeSession({ count: 4, tokens: 500 })
  await assert.rejects(
    compactSurfaceRegion({ platform, meter: meterFor(500), summarize: async () => ({ summary: [{ type: 'text', text: 'S'.repeat(200) }], provider: 'p', model: 'm' }), recover: () => false }, open, 2, 3, {}, { owner: null, stability: 'selected-span' }),
    (error) => error.code === 'busy',
  )
  const small = fakeSession({ count: 4, tokens: 10 })
  // How long a summary runs is the writer's judgement (ADR 0010): the transaction
  // does not compare it with the span it replaces.
  await compactSurfaceRegion({ platform, meter: meterFor(10), summarize: async () => ({ summary: [{ type: 'text', text: 'S'.repeat(200) }], provider: 'p', model: 'm' }), recover: () => false }, small, 2, 3, {}, { owner: 'current-turn', stability: 'whole-surface' })
  const checkpoint = small.snapshotEvents().find((event) => event.type === 'user/message' && event.data?.source?.kind === 'compact-checkpoint')
  assert.ok(JSON.stringify(checkpoint?.data?.content ?? '').includes('S'.repeat(200)))
  assert.equal(small.snapshotEvents().at(-1).type, 'compaction/end')
  assert.equal(small.snapshotEvents().at(-1).data.error, undefined)
})

test('the idle manual path writes a standalone bracket and flushes', async () => {
  const idle = fakeSession({ count: 4, tokens: 500, openTurn: null })
  let flushed = 0
  const result = await compactSurfaceRegion(
    { platform, meter: meterFor(500), summarize: async () => ({ summary: [{ type: 'text', text: 'S'.repeat(200) }], provider: 'p', model: 'm' }), recover: () => false },
    idle, 2, 3, {}, { owner: null, stability: 'selected-span', sourceCommandId: 'cmd-1', flush: async () => { flushed += 1 } },
  )
  assert.equal(flushed, 1)
  assert.equal(result.sourceCommandId, 'cmd-1')
  assert.equal(idle.snapshotEvents().at(-1).data.turn, null)
})

test('overflow recovery retries only after durable compaction, and respects the retry cap', async () => {
  const { registerTriggers } = await import('../src/policy/triggers.js')
  const handlers = {}
  const warnings = []
  const ctx = { on: (name, handler) => { handlers[name] = handler }, logger: { info() { }, warn: (message) => warnings.push(message) } }
  const calls = []
  const engine = {
    config: { maxOverflowRetries: 1 },
    compactIfNeeded: async (agent, trigger) => {
      calls.push(trigger)
      // The prune lands first (durable), the summary may then fail.
      agent.session.surface.replaceGeneration += 1
      if (agent.fail) throw new Error('summary failed')
      return { shadowedSeqs: [1], shadowedRange: { start: 1, end: 1 } }
    },
  }
  registerTriggers(ctx, engine, 'CONTEXT_WINDOW_EXCEEDED')
  const agent = () => ({ session: { surface: { replaceGeneration: 0 } } })
  const next = async () => 'next'
  // Other failures and aborted signals pass straight through.
  assert.equal(await handlers['agent/request-error']({ agent: agent(), failure: { code: 'OTHER' }, signal: new AbortController().signal }, next), 'next')
  assert.equal(await handlers['agent/request-error']({ agent: agent(), failure: { code: 'CONTEXT_WINDOW_EXCEEDED' }, signal: AbortSignal.abort() }, next), 'next')
  assert.deepEqual(calls, [])
  // A retry only when the surface actually changed.
  const stuck = agent()
  const original = engine.compactIfNeeded
  engine.compactIfNeeded = async () => null
  assert.equal(await handlers['agent/request-error']({ agent: stuck, failure: { code: 'CONTEXT_WINDOW_EXCEEDED' }, signal: new AbortController().signal }, next), 'next')
  engine.compactIfNeeded = original
  // Durable progress even when the summary then fails.
  const failing = agent()
  failing.fail = true
  assert.deepEqual(await handlers['agent/request-error']({ agent: failing, failure: { code: 'CONTEXT_WINDOW_EXCEEDED' }, signal: new AbortController().signal }, next), { kind: 'retry' })
  assert.equal(warnings.length, 1)
  // The retry cap: a second overflow on the same agent passes through.
  assert.equal(await handlers['agent/request-error']({ agent: failing, failure: { code: 'CONTEXT_WINDOW_EXCEEDED' }, signal: new AbortController().signal }, next), 'next')
  // Idle resets the counter.
  handlers['agent/status']({ agent: failing, status: 'idle' })
  assert.deepEqual(await handlers['agent/request-error']({ agent: failing, failure: { code: 'CONTEXT_WINDOW_EXCEEDED' }, signal: new AbortController().signal }, next), { kind: 'retry' })
  assert.deepEqual(calls, ['context-overflow', 'context-overflow'])
})

test('without a configured cap the overflow recovery gets three attempts, not one (A10)', async () => {
  const { registerTriggers } = await import('../src/policy/triggers.js')
  const handlers = {}
  const progressing = { config: {}, compactIfNeeded: async (agent) => { agent.session.surface.replaceGeneration += 1; return { shadowedSeqs: [1], shadowedRange: { start: 1, end: 1 } } } }
  registerTriggers({ on: (name, handler) => { handlers[name] = handler }, logger: { info() { }, warn() { } } }, progressing, 'CONTEXT_WINDOW_EXCEEDED')
  const agent = () => ({ session: { surface: { replaceGeneration: 0 } } })
  const signal = () => new AbortController().signal
  const next = async () => 'next'
  // A pass that lands something durable but leaves the context over the line:
  // each attempt is retried until the cap.
  const stuck = agent()
  assert.deepEqual(await handlers['agent/request-error']({ agent: stuck, failure: { code: 'CONTEXT_WINDOW_EXCEEDED' }, signal: signal() }, next), { kind: 'retry' })
  assert.deepEqual(await handlers['agent/request-error']({ agent: stuck, failure: { code: 'CONTEXT_WINDOW_EXCEEDED' }, signal: signal() }, next), { kind: 'retry' })
  assert.deepEqual(await handlers['agent/request-error']({ agent: stuck, failure: { code: 'CONTEXT_WINDOW_EXCEEDED' }, signal: signal() }, next), { kind: 'retry' })
  // The fourth passes through: the request is given up on.
  assert.equal(await handlers['agent/request-error']({ agent: stuck, failure: { code: 'CONTEXT_WINDOW_EXCEEDED' }, signal: signal() }, next), 'next')
})

test('the between-step check never fails the step', async () => {
  const { registerTriggers } = await import('../src/policy/triggers.js')
  const handlers = {}
  const ctx = { on: (name, handler) => { handlers[name] = handler }, logger: { info() { }, warn() { } } }
  registerTriggers(ctx, { config: {}, compactIfNeeded: async () => { throw new Error('boom') } }, 'CONTEXT_WINDOW_EXCEEDED')
  assert.equal(await handlers['agent/pre-step']({ agent: {}, signal: new AbortController().signal }, async () => 'next'), 'next')
  assert.equal(await handlers['agent/pre-step']({ agent: undefined, signal: new AbortController().signal }, async () => 'next'), 'next')
})

test('foldOldest re-plans after each fold so freshly formed groups are picked up, without retrying a unit', async () => {
  const { foldOldest } = await import('../src/policy/decide.js')
  const first = { id: 't-1' }
  const group = { id: 'fold-9' }
  let folds = 0
  const result = await foldOldest({
    candidates: [first],
    measure: () => 100,
    targetTokens: 0,
    minOne: false,
    foldUnit: async (unit) => {
      folds += 1
      return { result: { shadowedSeqs: [unit.id] } }
    },
    // The re-plan keeps offering the already folded unit; it must not be retried.
    replan: () => [first, group],
  })
  assert.deepEqual(result.folded.map((entry) => entry.unit.id), ['t-1', 'fold-9'])
  assert.equal(folds, 2)
})

test('the bundle defaults are billion-context\'s: growth step, bands, tiers, lengths, and no autoFold anywhere', async () => {
  const { DEFAULTS } = await import('dsh-taskline-core/settings')
  const compress = DEFAULTS.compress
  // The growth gate is a flat step; the bands are the shares; the tiers derive from the step.
  assert.equal(compress.nudgeGrowthTokens, 50000)
  assert.equal(compress.maxContextLimit, 0.75)
  assert.equal(compress.emergencyThresholdPercent, 0.95)
  assert.deepEqual(compress.tierNudgeTokens, { t1: 0, t2: 0, t3: 0 })
  assert.equal(compress.tiers, true)
  // The model is never promised an engine fold below the hard line.
  assert.ok(!('autoFold' in compress) && !('nudgeWaitTurns' in compress))
  // Tool results are stored once (CCR) instead of cut in place.
  assert.equal(compress.ccr.enabled, true)
  assert.equal(DEFAULTS.fold.pruneToolResults, undefined)
  // The recent zone and the length limits are the kernel defaults.
  assert.deepEqual([compress.preserveRecentMessages, compress.preserveRecentTokens], [3, 5000])
  assert.deepEqual([compress.minCompressRangeChars, compress.minSummaryLength, compress.maxSummaryLength], [5000, 50, 20000])
})


test('the nudge text: an efficiency note, the spec and the unit list; the distill trigger names its rules and targets', async () => {
  const { nudgeText } = await import('../src/nudge/state.js')
  const lines = pressureLines({ contextWindow: 1_000_000 })
  const plan = { units: [{ id: 't-1', title: 'work', tokens: 3000, fromSeq: 8, toSeq: 30, kind: 'task' }], refoldGroups: [] }
  // Tier 1: the summary spec and the foldable units, never a percentage.
  const text = nudgeText(plan, lines, { tier: 1, emergency: false, escalation: false })
  assert.match(text, /efficiency hint/)
  assert.match(text, /t-1 「work」/)
  assert.doesNotMatch(text, /%/)
  // Tier 2: the distillation rules and the target groups.
  const distillPlan = { units: [], refoldGroups: [{ id: 'fold-7', title: '再折叠（3 条摘要）', tokens: 4000, fromSeq: 7, toSeq: 20, fromPos: 2, toPos: 5, kind: 'summary-group', tiers: [1], counts: { 1: 3 } }] }
  const distill = nudgeText(distillPlan, lines, { tier: 2, emergency: false, escalation: true })
  assert.match(distill, /TIER 2/)
  assert.match(distill, /fold-7/)
  assert.match(distill, /DISTILLATION/)
  // The emergency voice replaces the header.
  const urgent = nudgeText(plan, lines, { tier: 1, emergency: true, escalation: false })
  assert.match(urgent, /Context limit reached/)
})

test('units up to the batch cap fold as one batch: one transaction, one summary call, adjacent or not', async () => {
  const unit = (id, fromSeq, toSeq, tokens) => ({ id, fromSeq, toSeq, tokens })
  const calls = []
  let total = 1000
  const foldUnit = async (batch) => {
    const units = Array.isArray(batch) ? batch : [batch]
    calls.push(units.map((entry) => entry.id))
    total -= units.reduce((sum, entry) => sum + entry.tokens, 0)
    return { result: { compactionId: `c${calls.length}` } }
  }
  // t-1a, t-1b, g-2 are adjacent on the surface; t-3 sits behind a small leftover
  // (seq 40) the planner did not offer — it is unprotected too, so it folds with the batch.
  const candidates = [unit('t-1#8', 8, 20, 300), unit('t-1#21', 21, 33, 300), unit('gap-34', 34, 39, 100), unit('t-3', 41, 60, 250)]
  const run = await foldOldest({ candidates, measure: () => total, targetTokens: 200, minOne: true, maxBatchTokens: 1000, foldUnit })
  assert.deepEqual(calls, [['t-1#8', 't-1#21', 'gap-34', 't-3']])
  assert.equal(run.folded.length, 1)
  assert.equal(run.folded[0].unit.id, 't-1#8')
})

test('the batch cap keeps a single oversized unit alone and splits a long run, adjacent or not', () => {
  const unit = (id, fromSeq, toSeq, tokens) => ({ id, fromSeq, toSeq, tokens })
  const queue = [unit('a', 1, 10, 40000), unit('b', 15, 20, 40000), unit('c', 41, 50, 40000)]
  assert.deepEqual(takeBatch(queue, 100000).batch.map((entry) => entry.id), ['a', 'b'])
  assert.deepEqual(takeBatch(queue, 20000).batch.map((entry) => entry.id), ['a'])
  assert.equal(takeBatch(queue, 100000).total, 80000)
})

test('an exempt tool result inside the protected window folds alone: no span runs from before the window across it', () => {
  const unit = (id, fromSeq, toSeq, tokens, kind = 'task') => ({ id, fromSeq, toSeq, tokens, kind, fromPos: fromSeq, toPos: toSeq })
  const nodes = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]
  // The window starts at node 16 (position 6); the tool result sits at positions 8..9.
  const t1 = unit('t-1', 10, 12, 3000)
  const t2 = unit('t-2', 13, 14, 3000)
  const tool = unit('tool-19', 18, 19, 3000, 'tool-result')
  const all = [t1, t2, tool]
  const solo = (entry) => entry.kind === 'tool-result'
  const even = () => true
  const first = takeBatch(all, 100000, all, solo)
  assert.deepEqual(first.batch.map((entry) => entry.id), ['t-1', 't-2'])
  const second = takeBatch(all.slice(first.batch.length), 100000, all, solo)
  assert.deepEqual(second.batch.map((entry) => entry.id), ['tool-19'])
  // The batch before the window ends before it; the tool result replaces only its own nodes.
  assert.equal(reachWindow(first.batch, nodes, 16, even, all).end, 15)
  assert.deepEqual(reachWindow(second.batch, nodes, 16, even, all), { batch: [tool], end: 19 })
  // First in the queue, it is alone too: the units behind it wait for the next batch.
  assert.deepEqual(takeBatch([tool, t1, t2], 100000, [tool, t1, t2], solo).batch.map((entry) => entry.id), ['tool-19'])
  // Without the rule the three fold as one batch and the span runs across the window.
  const joined = reachWindow(takeBatch(all, 100000, all).batch, nodes, 16, even, all)
  assert.deepEqual(joined.batch.map((entry) => entry.id), ['t-1', 't-2', 'tool-19'])
  assert.equal(joined.end, 19)
  // A forced batch (no reaching) is not told apart: its tiles fold as they are.
  assert.deepEqual(takeBatch(all, 100000, all).batch.map((entry) => entry.id), ['t-1', 't-2', 'tool-19'])
})

test('a fold record may cover a batch: every unit is validated; 0.2 task events surface as issues (§6.7)', () => {
  const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(2) } },
    { op: 'create', task: { id: 't-1.2', parentTaskId: 't-1', title: 'child', start: B(30) } },
    { op: 'close', id: 't-1.2', atSeq: 60, status: 'done', end: B(60) },
    {
      op: 'fold', by: 'engine', atSeq: 61, tokens: 5000, afterTokens: 400, summary: 's', compactionId: 'c1',
      unit: { id: 't-1#2', kind: 'task-segment', taskId: 't-1', fromSeq: 2, toSeq: 29 },
      units: [
        { id: 't-1#2', kind: 'task-segment', taskId: 't-1', fromSeq: 2, toSeq: 29 },
        { id: 't-1.2', kind: 'task', taskId: 't-1.2', fromSeq: 30, toSeq: 60 },
      ],
    },
  ])
  // §6.7: the 0.2 task events that used to feed the tree are refused now, and
  // the refusal is surfaced as issues — never fatal to the fold record itself.
  assert.deepEqual(tree.issues.map((issue) => issue.op), ['create', 'create', 'close'])
  assert.equal(tree.folds.length, 1)
  assert.equal(tree.folds[0].units.length, 2)
  const empty = foldTaskEvents([{ op: 'fold', by: 'engine', atSeq: 61, tokens: 1, afterTokens: 1, unit: { id: 'x', kind: 'task', fromSeq: 1, toSeq: 2 }, units: [] }])
  assert.match(empty.issues[0].message, /at least one unit/)
  assert.equal(empty.folds.length, 0)
})

test('the nudge, the compress tool and the prompt all carry the same summary spec', async () => {
  const { fill, texts } = await import('dsh-taskline-core/i18n')
  const { nudgeText } = await import('../src/nudge/state.js')
  const t = texts('en')
  assert.ok(t.summarySpec.long.includes('Key facts'))
  assert.ok(t.summarySpec.short.includes('Key facts'))
  const plan = { units: [{ id: 't-1', title: 'work', tokens: 3000, fromSeq: 8, toSeq: 30, kind: 'task' }], refoldGroups: [] }
  const lines = pressureLines({ contextWindow: 1_000_000 })
  const text = nudgeText(plan, lines, { tier: 1, emergency: false, escalation: false })
  assert.match(text, /Key facts/)
  // No percentage anywhere in the nudge.
  assert.doesNotMatch(text, /%/)
  assert.match(text, /Taskline nudge/)
})

// The LLM pieces fold/summarizer.js needs, as a host would hand them in.
class Assembler {
  constructor() { this.text = ''; this.stopped = undefined }
  push(chunk) { if (chunk.type === 'text-delta') this.text += chunk.delta; if (chunk.type === 'finish') this.stopped = chunk.reason }
  get finish() { return this.stopped ?? { kind: 'stop' } }
  blocks() { return [{ type: 'text', text: this.text }] }
  get usage() { return undefined }
}
class FakeLlmError extends Error { }
FakeLlmError.fromFailure = (failure) => Object.assign(new Error('failed'), { code: failure?.code })
const llm = { BlockAssembler: Assembler, LlmError: FakeLlmError, contentHasImage: () => false }

test('the engine summarizer sends the taskline spec as its one instruction, not the stock eight sections', async () => {
  const seen = []
  const ctx = { llm: { stream: async function*(options) { seen.push(options); yield { type: 'text-delta', index: 0, delta: '## t-1 one' }; yield { type: 'finish', reason: { kind: 'stop' } } } } }
  const agent = { session: { id: 's1', toolHistory: () => [], requestHeader: () => ({ config: { provider: 'minimax-cn', model: 'MiniMax-M4', reasoningEffort: 'max' } }) }, options: {} }
  const input = { tools: [{ type: 'function', name: 'read', parameters: { type: 'object' } }], messages: [{ role: 'user', content: [{ type: 'text', text: 'the span' }] }] }
  const result = await summarizeWithSpec(llm, ctx, { maxTokens: 8000 }, input, agent, undefined, { labels: ['t-1 one'] })
  // The request is the conversation's route, marked as one compaction call.
  // The conversation's own reasoning effort: a model that refuses a request without thinking refuses the summary too.
  assert.equal(seen[0].reasoningEffort, 'max')
  assert.equal(seen.length, 1)
  assert.equal(seen[0].provider, 'minimax-cn')
  assert.equal(seen[0].model, 'MiniMax-M4')
  assert.equal(seen[0].purpose, 'compaction')
  assert.equal(seen[0].maxTokens, 8000)
  assert.deepEqual(seen[0].tools, input.tools)
  // The prefix is replayed verbatim; the only new input is the final instruction.
  assert.deepEqual(seen[0].messages[0], input.messages[0])
  const last = seen[0].messages.at(-1)
  assert.equal(last.role, 'user')
  // One unit: one section under its own heading, the shape `compress` writes too.
  assert.match(last.content[0].text, /covers one taskline unit: t-1 one/)
  assert.match(last.content[0].text, /`## t-1 one`/)
  // Several units: one section per unit, in order, each under its listed heading.
  const many = summarizationInstruction(['t-1 one', 't-2 two'])
  assert.match(many, /covers these taskline units, in this order: t-1 one; t-2 two/)
  assert.match(many, /ONE section per unit/)
  assert.match(many, /heading `## <unitId> <title>` exactly as listed/)
  assert.doesNotMatch(last.content[0].text, /Primary Request and Intent/)
  assert.equal(result.summary[0].text, '## t-1 one')
  assert.equal(result.llmStreamCall, true)
  assert.equal(result.provider, 'minimax-cn')
  // Without labels the instruction is the spec alone.
  assert.equal(summarizationInstruction([]).includes('taskline unit'), false)
})

test('the engine summarizer fails closed on a truncated summary and follows the configured route first', async () => {
  const truncating = { llm: { stream: async function*() { yield { type: 'text-delta', index: 0, delta: 'cut' }; yield { type: 'finish', reason: { kind: 'max-tokens' } } } } }
  const agent = { session: { id: 's1', toolHistory: () => [] }, options: { provider: 'deepseek', model: 'x' } }
  await assert.rejects(summarizeWithSpec(llm, truncating, {}, { messages: [] }, agent), (error) => error.code === 'MAX_TOKENS')
  const seen = []
  const configured = { llm: { stream: async function*(options) { seen.push(options); yield { type: 'text-delta', index: 0, delta: 'ok' }; yield { type: 'finish', reason: { kind: 'stop' } } } } }
  await summarizeWithSpec(llm, configured, { summarizationProvider: 'summary-p', summarizationModel: 'summary-m', modelPolicies: [{ provider: 'summary-p', model: 'summary-m', maxTokens: 4096 }] }, { messages: [] }, agent)
  assert.deepEqual([seen[0].provider, seen[0].model, seen[0].maxTokens], ['summary-p', 'summary-m', 4096])
  // No effort anywhere: the request names none, as DSH's own summarizer does.
  assert.equal(seen[0].reasoningEffort, undefined)
})

test('a batch reaches the protected window: offered units inside the span join it, the end is balanced, a checkpoint stops it', () => {
  const unit = (id, fromSeq, toSeq, tokens) => ({ id, fromSeq, toSeq, tokens, fromPos: fromSeq, toPos: toSeq })
  const nodes = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]
  const batch = [unit('t-1', 10, 12, 300), unit('t-2', 14, 15, 300)]
  const even = (seq) => seq % 2 === 0
  // The window starts at 20; the latest balanced end before it is 18.
  const reached = reachWindow(batch, nodes, 20, even)
  assert.equal(reached.end, 18)
  assert.deepEqual(reached.batch.map((entry) => entry.id), ['t-1', 't-2'])
  // A unit the plan offers inside the reached span is absorbed, keeps its own id.
  const offered = [unit('t-1', 10, 12, 300), unit('t-2', 14, 15, 300), unit('t-3', 16, 17, 50)]
  const absorbed = reachWindow(batch, nodes, 20, even, offered)
  assert.deepEqual(absorbed.batch.map((entry) => entry.id), ['t-1', 't-2', 't-3'])
  // A unit offered beyond the balanced end (19 is not balanced, 18 is) is not absorbed,
  // and the end does not cut through it: it stops at the balanced cut before the unit.
  const beyond = reachWindow([unit('t-1', 10, 12, 300)], nodes, 20, even, [unit('t-9', 18, 19, 50)])
  assert.deepEqual(beyond.batch.map((entry) => entry.id), ['t-1'])
  assert.equal(beyond.end, 16)
  // A checkpoint position after the batch stops the reach: it is a prior summary and stays.
  const stopped = reachWindow([unit('t-1', 10, 12, 300)], nodes, 20, even, [], [7])
  assert.equal(stopped.end, 16)
  // Nothing balanced between the last unit and the window: the batch folds as it was.
  assert.deepEqual(reachWindow(batch, nodes, 20, () => false), { batch, end: 15 })
  // The window is not ahead of the batch, or is unknown: unchanged.
  assert.deepEqual(reachWindow(batch, nodes, 15, even), { batch, end: 15 })
  assert.deepEqual(reachWindow(batch, nodes, undefined, even), { batch, end: 15 })
})

test('a span never cuts through a unit the batch does not hold: it ends before one or takes it whole, and with no end it can use the batch waits', () => {
  const unit = (id, kind, taskId, fromSeq, toSeq, tokens) => ({ id, kind, taskId, fromSeq, toSeq, tokens, fromPos: fromSeq, toPos: toSeq })
  const task = (id, taskId, fromSeq, toSeq, tokens = 300) => unit(id, 'task', taskId, fromSeq, toSeq, tokens)
  const nodes = Array.from({ length: 22 }, (_, index) => 10 + index)
  const even = (seq) => seq % 2 === 0
  const t1 = task('t-1', 't-1', 10, 12)
  const t2 = task('t-2', 't-2', 14, 15)
  const t3 = task('t-3', 't-3', 16, 22)
  const t4 = task('t-4', 't-4', 21, 23, 170)
  const body = unit('tool-25', 'tool-result', 't-4', 24, 25, 500)
  const offered = [t1, t2, t3, t4, body]
  // The window starts at 26; the balanced cut in front of it, 24, lies inside the body (24..25).
  // t-4 overlaps t-3, which reaches further back: t-3 folds with it, whole, and the end is t-4's own.
  assert.deepEqual(reachWindow([t4], nodes, 26, even, offered), { batch: [t3, t4], end: 23 })
  // From further front no balanced cut lies between t-2 and the body that t-3 or t-4 does not
  // straddle: the span ends at the batch's own last unit, and those wait for a round of their own.
  assert.deepEqual(reachWindow([t1, t2], nodes, 26, even, offered), { batch: [t1, t2], end: 15 })
  // With the window further back the span reaches the next balanced cut.
  assert.deepEqual(reachWindow([t1, t2, t4], nodes, 30, even, offered), { batch: [t1, t2, t3, t4, body], end: 28 })
  // A unit the end would cut through (26..29; 28 lies inside it): the span ends before it, at 24.
  const cut = task('t-9', 't-9', 26, 29, 400)
  assert.deepEqual(reachWindow([t1], nodes, 30, even, [t1, cut]), { batch: [t1], end: 24 })
  // A batch unit that ends inside it (26..28) has no end it may use: the batch waits.
  const overlaps = task('t-8', 't-8', 26, 28, 400)
  assert.deepEqual(reachWindow([t1, overlaps], nodes, 30, even, [t1, overlaps, cut]), { batch: [], end: undefined })
  // With room for the whole of it, it joins the batch.
  assert.deepEqual(reachWindow([t1, overlaps], nodes, 31, even, [t1, overlaps, cut]), { batch: [t1, overlaps, cut], end: 30 })
})

test('foldOldest keeps a batch from crossing an offered unit it does not hold', async () => {
  const unit = (id, fromSeq, toSeq, tokens) => ({ id, fromSeq, toSeq, tokens, fromPos: fromSeq, toPos: toSeq })
  const calls = []
  let total = 100000
  const run = await foldOldest({
    candidates: [unit('a', 10, 12, 30000), unit('b', 20, 22, 30000)],
    offered: () => [unit('a', 10, 12, 30000), unit('t-small', 14, 16, 500), unit('b', 20, 22, 30000)],
    measure: () => total,
    targetTokens: 0,
    minOne: true,
    maxBatchTokens: 100000,
    foldUnit: async (entry) => { const list = Array.isArray(entry) ? entry : [entry]; calls.push(list.map((x) => x.id)); total -= list.reduce((sum, x) => sum + x.tokens, 0); return { result: {} } },
  })
  assert.deepEqual(calls, [['a'], ['b']])
  assert.equal(run.folded.length, 2)
})

test('splitSections cuts a checkpoint into per-unit sections by heading, in any order', () => {
  const units = [{ id: 't-1' }, { id: 't-2' }, { id: 'gap-7' }]
  const text = 'intro\n## t-2 two\nbody B\nmore B\n## t-1 one\nbody A\n## not-a-unit\nignored'
  const sections = splitSections(text, units)
  // Only a listed unit's heading opens a section; any other heading belongs to
  // the unit it sits under, so a unit's own sub-headings survive.
  assert.equal(sections.get('t-1'), '## t-1 one\nbody A\n## not-a-unit\nignored')
  assert.equal(sections.get('t-2'), '## t-2 two\nbody B\nmore B')
  // A heading the checkpoint never wrote: empty, so the record keeps the unit's share.
  assert.equal(sections.get('gap-7'), '')
})

test('sectionBody drops the title line a summary starts with, and leaves everything else', () => {
  // The spec asks for a title line; the checkpoint carries `## <unitId> <title>` already.
  assert.equal(sectionBody('t-1 甲：样本甲\n\n用户要求 —— 无。\n关键事实 —— 读了一个文件。'), '用户要求 —— 无。\n关键事实 —— 读了一个文件。')
  assert.equal(sectionBody('## t-1 one\n\n## One, a title\n\nRequest — none.\nKey facts — read a file.'), 'Request — none.\nKey facts — read a file.')
  // Bold or bulleted labels still start a section.
  assert.equal(sectionBody('A title\n**Decisions** — none.\n- Open items — none.'), '**Decisions** — none.\n- Open items — none.')
  // No title to drop: the body already starts with a section, or there is no section at all.
  assert.equal(sectionBody('用户要求 —— 无。\n未完事项 —— 无。'), '用户要求 —— 无。\n未完事项 —— 无。')
  assert.equal(sectionBody('just a line\nand another'), 'just a line\nand another')
  // Prose before the first section is content, not a title: it stays.
  assert.equal(sectionBody('first thought\nsecond thought\n用户要求 —— 无。'), 'first thought\nsecond thought\n用户要求 —— 无。')
  assert.equal(sectionBody(undefined), '')
})

test('a section counts only when it is smaller than the unit\'s own text, both priced the same way', () => {
  const original = '[seq 7 · user]\nread one file'
  // A summary that shrinks the unit stands.
  assert.deepEqual(sectionSize('short', original), { tokens: estimateTokens('short'), originalTokens: estimateTokens(original), smaller: true })
  // One that does not leaves the unit out of the fold.
  assert.equal(sectionSize('x'.repeat(original.length * 4), original).smaller, false)
  // Nothing written never folds; nothing to compare against always fits.
  assert.equal(sectionSize('   ', original).smaller, false)
  assert.deepEqual(sectionSize('body', ''), { tokens: estimateTokens('body'), originalTokens: 0, smaller: true })
})

test('a unit that does not fold splits the batch around it; the last run reaches the span end', () => {
  const item = (id, from, to) => ({ entry: { id }, from, to })
  const a = item('a', 1, 2), b = item('b', 4, 5), c = item('c', 7, 8), d = item('d', 10, 12)
  const kept = new Set(['a', 'b', 'd'])
  // c does not fold: the run before it ends at its own last node, d reaches the span's end.
  const { runs } = partitionRuns([a, b, c, d], (entry) => kept.has(entry.entry.id), 14)
  assert.deepEqual(runs.map((run) => ({ ids: run.items.map((entry) => entry.entry.id), end: run.end })), [{ ids: ['a', 'b'], end: 5 }, { ids: ['d'], end: 14 }])
  // With units after the last folded one left out, no run reaches past what it folds.
  const tail = partitionRuns([a, c, b, d], (entry) => kept.has(entry.entry.id) && entry !== d, 14)
  assert.deepEqual(tail.runs.map((run) => run.end), [2, 5])
  assert.equal(partitionRuns([c], () => false, 14).runs.length, 0)
})
test('groupRuns: a checkpoint no unit covers ends the run; fillGaps lets unnamed units ride along and reports them', () => {
  const unit = (id, fromPos, toPos) => ({ id, fromPos, toPos, fromSeq: fromPos * 10, toSeq: toPos * 10 })
  const a = unit('a', 1, 2)
  const b = unit('b', 6, 7)
  const middle = unit('m', 4, 4)
  // Default: an unnamed unit in the way splits the fold into two replacements.
  assert.deepEqual(groupRuns([a, b], [a, middle, b]).map((run) => run.units.map((entry) => entry.id)), [['a'], ['b']])
  // With the switch on it rides along, and the run says the engine wrote its section.
  const filled = groupRuns([a, b], [a, middle, b], { fillGaps: true })
  assert.deepEqual(filled.map((run) => [run.units.map((entry) => entry.id), run.filled]), [[['a', 'm', 'b'], ['m']]])
  // A checkpoint between the two that no unit covers ends the run either way: it is a prior summary.
  assert.deepEqual(groupRuns([a, b], [a, b], { fillGaps: true, obstacles: [4] }).map((run) => run.units.map((entry) => entry.id)), [['a'], ['b']])
  assert.deepEqual(groupRuns([a, b], [a, b], { obstacles: [4] }).map((run) => run.units.map((entry) => entry.id)), [['a'], ['b']])
  // A checkpoint outside the stretch between them changes nothing.
  assert.deepEqual(groupRuns([a, b], [a, b], { obstacles: [9] }).map((run) => run.units.map((entry) => entry.id)), [['a', 'b']])
})

test('unitOf: a batch unit stands for its own span, with the batch range kept for widening', () => {
  const record = {
    unitId: 't-1', kind: 'task', fromSeq: 10, toSeq: 20,
    units: [{ id: 't-1', kind: 'task', fromSeq: 10, toSeq: 20, title: 'one' }, { id: 't-2', kind: 'task', fromSeq: 24, toSeq: 30, title: 'two' }],
    span: { fromSeq: 10, toSeq: 30 },
  }
  const second = unitOf([record], 't-2')
  assert.equal(second.fromSeq, 24)
  assert.equal(second.toSeq, 30)
  assert.deepEqual(second.span, { fromSeq: 10, toSeq: 30 })
  // The record's own unit id still stands for the record.
  assert.equal(unitOf([record], 't-1').toSeq, 20)
  assert.equal(unitOf([record], 'nope'), undefined)
  // A record's own unit id stands for the record itself, with no widening range.
  const plain = unitOf([{ unitId: 'x', kind: 'gap', fromSeq: 1, toSeq: 3, units: [{ id: 'x', kind: 'gap', fromSeq: 1, toSeq: 3 }] }], 'x')
  assert.equal(plain.fromSeq, 1)
  assert.equal(plain.span, undefined)
})

test('reachWindow decides by position when a unit\'s seqs run backwards (checkpoints written in the other order)', () => {
  // Positions 0..5 hold seqs 10, 11, 12, 20, 13, 14: the re-fold group covers
  // positions 2..3, whose seqs (12 and 20) descend while its positions ascend.
  const nodes = [10, 11, 12, 20, 13, 14]
  const group = { id: 'fold-12', fromSeq: 12, toSeq: 20, fromPos: 2, toPos: 3 }
  // The window is at position 5; the reach ends at the last balanced node before it.
  assert.deepEqual(reachWindow([group], nodes, 14, () => true, [group]), { batch: [group], end: 13 })
  // A checkpoint at position 4 stops the reach at the group's own end.
  assert.deepEqual(reachWindow([group], nodes, 14, () => true, [group], [4]), { batch: [group], end: 20 })
  // An offered unit inside the reached span joins the batch, in surface order; one
  // before the batch's first unit is not in the span and stays out.
  const inner = { id: 't-9', fromSeq: 13, toSeq: 13, fromPos: 4, toPos: 4 }
  const before = { id: 't-8', fromSeq: 11, toSeq: 11, fromPos: 1, toPos: 1 }
  assert.deepEqual(reachWindow([group], nodes, 14, () => true, [group, inner, before]).batch.map((entry) => entry.id), ['fold-12', 't-9'])
})

test('a span never cuts into a task no unit covers: where such a task begins is an obstacle', () => {
  const nodes = [10, 11, 12, 13, 14, 15, 16, 17, 18]
  const taskAt = [null, 't-1', 't-1', 't-1', 't-2', 't-2', null, 't-3', 't-3']
  const unit = (id, taskId, fromPos, toPos) => ({ id, taskId, fromPos, toPos, fromSeq: nodes[fromPos], toSeq: nodes[toPos] })
  // t-1 folds: the open task behind it begins at position 4, the next one at 7.
  assert.deepEqual(uncoveredTaskStarts(nodes, taskAt, [unit('t-1', 't-1', 1, 3)]), [4, 7])
  // A tool result folded by exemption covers only itself: its task resumes right behind it.
  assert.deepEqual(uncoveredTaskStarts(nodes, taskAt, [unit('t-1', 't-1', 1, 3), unit('tool-14', 't-2', 4, 4)]), [5, 7])
  // Every attributed position covered: nothing to stop at.
  assert.deepEqual(uncoveredTaskStarts(nodes, taskAt, [unit('t-1', 't-1', 1, 3), unit('t-2', 't-2', 4, 5), unit('gap-17', null, 7, 8)]), [])
  // Without attribution nothing is an obstacle.
  assert.deepEqual(uncoveredTaskStarts(nodes, undefined, []), [])
})

test('worthwhileOf: a nudge-model decision answers yes only on strict JSON', () => {
  assert.equal(worthwhileOf('{"worthwhile": true}'), true)
  assert.equal(worthwhileOf('{"worthwhile": false}'), false)
  assert.equal(worthwhileOf('{"worthwhile": "yes"}'), false)
  assert.equal(worthwhileOf('yes, {"worthwhile": true}'), true)
  assert.equal(worthwhileOf('I think so'), false)
  assert.equal(worthwhileOf(''), false)
  assert.equal(worthwhileOf(undefined), false)
})

test('summarizeWithSpec accepts an instruction and an output cap of its own (the nudge-model side call)', async () => {
  const seen = []
  const ctx = { llm: { stream: async function*(options) { seen.push(options); yield { type: 'text-delta', index: 0, delta: '{"worthwhile": true}' }; yield { type: 'finish', reason: { kind: 'stop' } } } } }
  const agent = { session: { id: 's1', toolHistory: () => [], requestHeader: () => ({ config: { provider: 'p', model: 'm' } }) }, options: {} }
  const result = await summarizeWithSpec(llm, ctx, { maxTokens: 8000 }, { messages: [{ role: 'user', content: [{ type: 'text', text: 'history' }] }] }, agent, undefined, { instruction: 'worth it?', outputTokens: 200 })
  // The custom instruction is the one final user message, and the cap is the side call's, not the config's.
  const instruction = seen[0].messages.at(-1)
  assert.equal(instruction.role, 'user')
  assert.equal(instruction.content[0].text, 'worth it?')
  assert.equal(seen[0].maxTokens, 200)
  assert.equal(worthwhileOf(result.summary.map((block) => block.text).join('')), true)
})
