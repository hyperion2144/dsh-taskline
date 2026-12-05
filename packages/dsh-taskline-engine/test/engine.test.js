import test from 'node:test'
import assert from 'node:assert/strict'

import { countEngineRows, renameEngines } from '../src/host/hook.js'
import { nudgeState } from '../src/nudge/state.js'
import { decide, foldOldest, takeBatch } from '../src/policy/decide.js'
import { foldTaskEvents } from 'dsh-taskline-core/model'
import { estimateTokens } from '../src/nudge/state.js'
import { compactSurfaceRegion } from '../src/transaction/region.js'
import { summarizeWithSpec, summarizationInstruction } from '../src/fold/summarizer.js'

const settings = { pressure: { softRatio: 0.6, hardRatio: 0.85, nudgeWaitTurns: 3, autoFold: true } }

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

test('decision: nudge at soft, fold at hard or after an unanswered nudge, nothing below soft', () => {
  const idle = { active: false, handled: false, turnsSince: Infinity }
  const outstanding = (turns) => ({ active: true, handled: false, turnsSince: turns })
  assert.equal(decide({ ratio: 0.3, settings, nudge: idle, hasCandidates: true }), 'none')
  assert.equal(decide({ ratio: 0.65, settings, nudge: idle, hasCandidates: true }), 'nudge')
  assert.equal(decide({ ratio: 0.65, settings, nudge: outstanding(1), hasCandidates: true }), 'wait')
  assert.equal(decide({ ratio: 0.65, settings, nudge: outstanding(3), hasCandidates: true }), 'fold')
  assert.equal(decide({ ratio: 0.65, settings, nudge: outstanding(3), hasCandidates: false }), 'none')
  assert.equal(decide({ ratio: 0.9, settings, nudge: idle, hasCandidates: true }), 'fold')
  assert.equal(decide({ ratio: 0.9, settings, nudge: idle, hasCandidates: false }), 'none')
  assert.equal(decide({ ratio: 0.9, settings: { pressure: { ...settings.pressure, autoFold: false } }, nudge: idle, hasCandidates: true }), 'none')
  assert.equal(decide({ ratio: 0.65, settings, nudge: { active: false, handled: true, turnsSince: 0 }, hasCandidates: true }), 'wait')
  assert.equal(decide({ ratio: null, settings, nudge: idle, hasCandidates: true }), 'none')
  assert.equal(decide({ ratio: 0.65, settings, nudge: idle, hasCandidates: false }), 'none')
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

test('a nudge stays active until a fold lands after it; turns are counted from the log', () => {
  const session = { snapshotEvents: () => [{ type: 'turn/end', seq: 5 }, { type: 'turn/end', seq: 9 }] }
  const tree = { nudges: [{ pressure: 0.7, atSeq: 3 }], folds: [] }
  assert.deepEqual(nudgeState(tree, session), { active: true, handled: false, turnsSince: 2, atSeq: 3 })
  const handled = { nudges: [{ pressure: 0.7, atSeq: 3 }], folds: [{ atSeq: 6 }] }
  assert.deepEqual(nudgeState(handled, session), { active: false, handled: true, turnsSince: 2, atSeq: 3 })
  assert.equal(nudgeState({ nudges: [], folds: [] }, session).active, false)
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
      if (type === 'user/message' && options?.surfaceOp?.op === 'replace') {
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

test('an idle manual transaction refuses an open turn and a summary that is not smaller', async () => {
  const open = fakeSession({ count: 4, tokens: 500 })
  await assert.rejects(
    compactSurfaceRegion({ platform, meter: meterFor(500), summarize: async () => ({ summary: [{ type: 'text', text: 'S'.repeat(200) }], provider: 'p', model: 'm' }), recover: () => false }, open, 2, 3, {}, { owner: null, stability: 'selected-span' }),
    (error) => error.code === 'busy',
  )
  const small = fakeSession({ count: 4, tokens: 10 })
  await assert.rejects(
    compactSurfaceRegion({ platform, meter: meterFor(10), summarize: async () => ({ summary: [{ type: 'text', text: 'S'.repeat(200) }], provider: 'p', model: 'm' }), recover: () => false }, small, 2, 3, {}, { owner: 'current-turn', stability: 'whole-surface' }),
    /summary is not smaller/,
  )
  // The failed attempt still closed its bracket so the lock is released.
  assert.equal(small.snapshotEvents().at(-1).type, 'compaction/end')
  assert.ok(small.snapshotEvents().at(-1).data.error !== undefined)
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
  const ctx = { on: (name, handler) => { handlers[name] = handler }, logger: { info() {}, warn: (message) => warnings.push(message) } }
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

test('only units large enough for a framed summary trigger or feed an engine fold', () => {
  const settings = { pressure: { softRatio: 0.6, hardRatio: 0.85, nudgeWaitTurns: 3, autoFold: true } }
  const idle = { active: false, handled: false, turnsSince: Infinity, atSeq: null }
  const outstanding = (turns) => ({ active: true, handled: false, turnsSince: turns, atSeq: 1 })
  // Small units are still offered to the model...
  assert.equal(decide({ ratio: 0.65, settings, nudge: idle, hasCandidates: true, engineCandidates: false }), 'nudge')
  // ...but never trigger an engine fold: no summarizer call that cannot shrink them, no loop.
  assert.equal(decide({ ratio: 0.65, settings, nudge: outstanding(5), hasCandidates: true, engineCandidates: false }), 'wait')
  assert.equal(decide({ ratio: 0.9, settings, nudge: idle, hasCandidates: true, engineCandidates: false }), 'none')
  assert.equal(decide({ ratio: 0.9, settings, nudge: idle, hasCandidates: true, engineCandidates: true }), 'fold')
})

test('the nudge only promises automatic folding when autoFold is on', async () => {
  const { nudgeText } = await import('../src/nudge/state.js')
  const plan = { units: [{ id: 't-1', title: 'work', tokens: 3000, fromSeq: 8, toSeq: 30, kind: 'task' }], refoldGroups: [] }
  const pressure = { ratio: 0.65, totalTokens: 65000, contextWindow: 100000 }
  const base = { pressure: { softRatio: 0.6, hardRatio: 0.85, nudgeWaitTurns: 3 } }
  assert.match(nudgeText(plan, pressure, { ...base, pressure: { ...base.pressure, autoFold: true } }), /folded by the engine/)
  const off = nudgeText(plan, pressure, { ...base, pressure: { ...base.pressure, autoFold: false } })
  assert.doesNotMatch(off, /folded by the engine/)
  assert.match(off, /does not fold automatically/)
  assert.match(off, /does not fold automatically/)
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

test('a fold record may cover a batch: every unit is validated and credited to its task', () => {
  const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })
  const tree = foldTaskEvents([
    { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(2) } },
    { op: 'create', task: { id: 't-1.2', parentTaskId: 't-1', title: 'child', start: B(30) } },
    { op: 'close', id: 't-1.2', atSeq: 60, status: 'done', end: B(60) },
    {
      op: 'fold', by: 'engine', atSeq: 61, tokens: 5000, afterTokens: 400, summary: 's', compactionId: 'c1',
      unit: { id: 't-1#2', kind: 'task-partial', taskId: 't-1', fromSeq: 2, toSeq: 29 },
      units: [
        { id: 't-1#2', kind: 'task-partial', taskId: 't-1', fromSeq: 2, toSeq: 29 },
        { id: 't-1.2', kind: 'task', taskId: 't-1.2', fromSeq: 30, toSeq: 60 },
      ],
    },
  ])
  assert.deepEqual(tree.issues, [])
  assert.equal(tree.folds.length, 1)
  assert.equal(tree.folds[0].units.length, 2)
  assert.deepEqual(tree.tasks.get('t-1').foldedRanges.map((range) => range.unitId), ['t-1#2'])
  assert.deepEqual(tree.tasks.get('t-1.2').foldedRanges.map((range) => range.unitId), ['t-1.2'])
  assert.equal(tree.tasks.get('t-1.2').foldState, 'full')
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
  const pressure = { ratio: 0.65, totalTokens: 65000, contextWindow: 100000 }
  const text = nudgeText(plan, pressure, { pressure: { softRatio: 0.6, hardRatio: 0.85, nudgeWaitTurns: 3, autoFold: true } })
  assert.match(text, /Key facts/)
  assert.match(text, /5–15%/)
  assert.match(text, /Taskline nudge/)
  // Each unit comes with a target length, so the model does not compute a ratio.
  assert.match(text, /write \d+–\d+ tokens/)
  assert.ok(fill(t.nudge.header, { percent: 65, used: '65k', window: '100k', soft: 60 }).includes('65%'))
})

// The LLM pieces fold/summarizer.js needs, as a host would hand them in.
class Assembler {
  constructor() { this.text = ''; this.stopped = undefined }
  push(chunk) { if (chunk.type === 'text-delta') this.text += chunk.delta; if (chunk.type === 'finish') this.stopped = chunk.reason }
  get finish() { return this.stopped ?? { kind: 'stop' } }
  blocks() { return [{ type: 'text', text: this.text }] }
  get usage() { return undefined }
}
class FakeLlmError extends Error {}
FakeLlmError.fromFailure = (failure) => Object.assign(new Error('failed'), { code: failure?.code })
const llm = { BlockAssembler: Assembler, LlmError: FakeLlmError, contentHasImage: () => false }

test('the engine summarizer sends the taskline spec as its one instruction, not the stock eight sections', async () => {
  const seen = []
  const ctx = { llm: { stream: async function* (options) { seen.push(options); yield { type: 'text-delta', index: 0, delta: '## t-1 one' }; yield { type: 'finish', reason: { kind: 'stop' } } } } }
  const agent = { session: { id: 's1', toolHistory: () => [], requestHeader: () => ({ config: { provider: 'minimax-cn', model: 'MiniMax-M4', reasoningEffort: 'max' } }) }, options: {} }
  const input = { tools: [{ type: 'function', name: 'read', parameters: { type: 'object' } }], messages: [{ role: 'user', content: [{ type: 'text', text: 'the span' }] }] }
  const result = await summarizeWithSpec(llm, ctx, { maxTokens: 8000 }, input, agent, undefined, ['t-1 one'])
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
  assert.match(last.content[0].text, /covers these taskline units: t-1 one/)
  assert.match(last.content[0].text, /First line: a title naming the unit/)
  assert.doesNotMatch(last.content[0].text, /Primary Request and Intent/)
  assert.equal(result.summary[0].text, '## t-1 one')
  assert.equal(result.llmStreamCall, true)
  assert.equal(result.provider, 'minimax-cn')
  // Without labels the instruction is the spec alone.
  assert.equal(summarizationInstruction([]).includes('covers these taskline units'), false)
})

test('the engine summarizer fails closed on a truncated summary and follows the configured route first', async () => {
  const truncating = { llm: { stream: async function* () { yield { type: 'text-delta', index: 0, delta: 'cut' }; yield { type: 'finish', reason: { kind: 'max-tokens' } } } } }
  const agent = { session: { id: 's1', toolHistory: () => [] }, options: { provider: 'deepseek', model: 'x' } }
  await assert.rejects(summarizeWithSpec(llm, truncating, {}, { messages: [] }, agent), (error) => error.code === 'MAX_TOKENS')
  const seen = []
  const configured = { llm: { stream: async function* (options) { seen.push(options); yield { type: 'text-delta', index: 0, delta: 'ok' }; yield { type: 'finish', reason: { kind: 'stop' } } } } }
  await summarizeWithSpec(llm, configured, { summarizationProvider: 'summary-p', summarizationModel: 'summary-m', modelPolicies: [{ provider: 'summary-p', model: 'summary-m', maxTokens: 4096 }] }, { messages: [] }, agent)
  assert.deepEqual([seen[0].provider, seen[0].model, seen[0].maxTokens], ['summary-p', 'summary-m', 4096])
  // No effort anywhere: the request names none, as DSH's own summarizer does.
  assert.equal(seen[0].reasoningEffort, undefined)
})
