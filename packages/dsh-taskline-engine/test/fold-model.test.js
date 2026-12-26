import test from 'node:test'
import assert from 'node:assert/strict'

import { FOLD_SLOT, summarizeWithSpec, summarizationTarget } from '../src/fold/summarizer.js'
import { FOLD_TASK, installFoldSlot } from '../src/fold/model-slot.js'

// DSH 0.4 auxiliary models: the fold task picks the model and reasoning effort
// for every summary the engine writes. These pin where a request goes and — the
// part that decides the bill — whether it may replay the conversation's prefix.

const PRIMARY = { provider: 'minimax-cn', model: 'MiniMax-M4' }
const agentOf = (route = PRIMARY, reasoningEffort = 'max') => ({
  session: { id: 's1', toolHistory: () => [], requestHeader: () => ({ config: { ...route, reasoningEffort } }) },
  options: {},
})
const slotOf = (route, requestedEffort = undefined) => ({ resolve: async () => ({ route, ...requestedEffort === undefined ? {} : { requestedEffort } }) })
const optionsAgent = { options: { ...PRIMARY } }

test('without a slot the request goes to the conversation\'s own route, replaying the prefix', async () => {
  assert.deepEqual(await summarizationTarget({}, agentOf(), undefined), { target: PRIMARY, own: true, requestedEffort: undefined })
  assert.deepEqual(await summarizationTarget({}, optionsAgent, null), { target: PRIMARY, own: true, requestedEffort: undefined })
  assert.equal(await summarizationTarget({}, { options: {} }, undefined), undefined, 'nothing to route to')
})

test('a slot that resolves to the primary model stays the conversation\'s own route', async () => {
  const found = await summarizationTarget({}, agentOf(), slotOf(PRIMARY))
  assert.deepEqual(found, { target: PRIMARY, own: true, requestedEffort: undefined })
})

test('a slot that resolves elsewhere (the auxiliary model, a pinned pair) is not own: the span goes alone', async () => {
  const other = { provider: 'deepseek-official', model: 'deepseek-flash' }
  const found = await summarizationTarget({}, agentOf(), slotOf(other, 'low'))
  assert.deepEqual(found, { target: other, own: false, requestedEffort: 'low' })
})

test('the task\'s own effort wins over the conversation\'s; absent, the conversation\'s is kept', async () => {
  // Same route, an explicit effort from the preference row.
  assert.equal((await summarizationTarget({}, agentOf(), slotOf(PRIMARY, 'low'))).requestedEffort, 'low')
  // A different route without an effort row: the service left it to the caller.
  assert.equal((await summarizationTarget({}, agentOf(), slotOf({ provider: 'a', model: 'b' }))).requestedEffort, undefined)
})

test('the stock engine\'s configured summarization pair outranks the slot', async () => {
  const calls = []
  const config = { summarizationProvider: 'summary-p', summarizationModel: 'summary-m' }
  const found = await summarizationTarget(config, agentOf(), { resolve: async (...args) => { calls.push(args); return { route: PRIMARY } } })
  assert.deepEqual(found, { target: { provider: 'summary-p', model: 'summary-m' }, own: false, requestedEffort: undefined })
  assert.deepEqual(calls, [], 'the slot is not even asked')
})

test('a slot that cannot answer does not lose the fold: the conversation\'s route takes it', async () => {
  const broken = { resolve: async () => { throw new Error('AUXILIARY_MODEL_UNAVAILABLE') } }
  assert.deepEqual(await summarizationTarget({}, agentOf(), broken), { target: PRIMARY, own: true, requestedEffort: undefined })
  // Unless the caller aborted: that is the caller's decision, not a route failure.
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(summarizationTarget({}, agentOf(), broken, controller.signal), /AUXILIARY_MODEL_UNAVAILABLE/)
  // A slot that resolves to nothing (no primary, no auxiliary) falls through to "no route".
  assert.equal(await summarizationTarget({}, { options: {} }, slotOf(undefined)), undefined)
})

test('the slot is asked for the conversation\'s own route as its primary', async () => {
  const asked = []
  await summarizationTarget({}, agentOf(), { resolve: async (primary) => { asked.push(primary); return { route: PRIMARY } } })
  assert.deepEqual(asked, [PRIMARY])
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

const text = (role, value) => ({ role, content: [{ type: 'text', text: value }] })

async function withSlot(slot, run) {
  const previous = globalThis[FOLD_SLOT]
  globalThis[FOLD_SLOT] = { ready: Promise.resolve(slot) }
  try { return await run() } finally {
    if (previous === undefined) delete globalThis[FOLD_SLOT]
    else globalThis[FOLD_SLOT] = previous
  }
}

test('summarizeWithSpec reads the published slot: another model gets the span alone, with the task\'s effort', async () => {
  const seen = []
  const ctx = { llm: { stream: async function*(options) { seen.push(options); yield { type: 'text-delta', index: 0, delta: 'ok' }; yield { type: 'finish', reason: { kind: 'stop' } } } } }
  const input = { messages: [text('system', 'sys'), text('user', 'span')], replay: [text('system', 'sys'), text('user', 'earlier'), text('user', 'span')], spanAt: 2, endSeq: 9 }
  const other = { provider: 'deepseek-official', model: 'deepseek-flash' }
  await withSlot(slotOf(other, 'low'), async () => {
    await summarizeWithSpec(llm, ctx, { maxTokens: 8000 }, input, agentOf(), undefined, { labels: ['t-1 one'] })
  })
  assert.equal(seen.length, 1)
  assert.equal(seen[0].provider, 'deepseek-official')
  assert.equal(seen[0].reasoningEffort, 'low', "the task's effort, not the conversation's 'max'")
  // Not the conversation's route: the leading replay is not sent, only the span.
  assert.deepEqual(seen[0].messages.map((message) => message.role), ['system', 'user', 'user'])
})

test('summarizeWithSpec with the slot on the primary model keeps the replay and the conversation\'s effort', async () => {
  const seen = []
  const ctx = { llm: { stream: async function*(options) { seen.push(options); yield { type: 'text-delta', index: 0, delta: 'ok' }; yield { type: 'finish', reason: { kind: 'stop' } } } } }
  const input = { messages: [text('system', 'sys'), text('user', 'span')], replay: [text('system', 'sys'), text('user', 'earlier'), text('user', 'span')], spanAt: 2, endSeq: 9 }
  await withSlot(slotOf(PRIMARY), async () => {
    await summarizeWithSpec(llm, ctx, { maxTokens: 8000 }, input, agentOf(), undefined, { labels: ['t-1 one'] })
  })
  assert.equal(seen[0].provider, 'minimax-cn')
  assert.equal(seen[0].reasoningEffort, 'max')
  // The replay is sent: the conversation's route reads it from its cache (ADR 0014).
  // It carries the leading prefix through the span, the span last.
  const bodies = seen[0].messages.slice(0, 3).map((message) => message.content[0].text)
  assert.equal(bodies.includes('earlier'), true, 'the leading prefix is part of the request')
  assert.equal(seen[0].messages.at(-1).role, 'user', 'the instruction closes the request')
})

test('a latch that rejects (a declaration the service refused) folds on the conversation\'s route', async () => {
  const seen = []
  const ctx = { llm: { stream: async function*(options) { seen.push(options); yield { type: 'text-delta', index: 0, delta: 'ok' }; yield { type: 'finish', reason: { kind: 'stop' } } } } }
  const previous = globalThis[FOLD_SLOT]
  globalThis[FOLD_SLOT] = { ready: Promise.reject(new Error('AUXILIARY_TASK_CONFLICT')) }
  try {
    await summarizeWithSpec(llm, ctx, { maxTokens: 8000 }, { messages: [text('user', 'span')] }, agentOf())
  } finally {
    if (previous === undefined) delete globalThis[FOLD_SLOT]
    else globalThis[FOLD_SLOT] = previous
  }
  assert.equal(seen[0].provider, 'minimax-cn')
})

test('installFoldSlot publishes a latch and withdraws it again', async () => {
  assert.equal(FOLD_TASK, 'taskline-fold')
  const previous = globalThis[FOLD_SLOT]
  // No auxiliary-model package in this process: the latch settles to "no slot".
  const dispose = installFoldSlot({})
  const latch = globalThis[FOLD_SLOT]
  assert.notEqual(latch, undefined)
  assert.equal(await latch.ready, undefined)
  dispose()
  assert.equal(globalThis[FOLD_SLOT], previous)
})
