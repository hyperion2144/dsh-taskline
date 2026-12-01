import test from 'node:test'
import assert from 'node:assert/strict'

import { sessionOf } from './support/fakes.js'
import { buildSummarizationInput } from '../src/transaction/input.js'
import { messageText, replayedPrefix, spanOpening } from '../src/fold/replay.js'
import { summarizeWithSpec } from '../src/fold/summarizer.js'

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
const leading = [text('system', 'sys'), text('user', 'turn one'), text('assistant', 'done'), text('user', 'turn two'), text('assistant', 'fine')]

test("the summarization input keeps the span and adds the conversation's own prefix through the span's end", () => {
  const tools = [{ type: 'function', name: 'read', parameters: { type: 'object' } }]
  const session = { ...sessionOf({ count: 7, tokens: 50 }), requestHeader: () => ({ tools, config: { provider: 'p', model: 'm' } }) }
  // The surface: the system head, then user and assistant messages.
  assert.deepEqual(session.surface.nodes, [1, 2, 3, 4, 5, 6, 7])
  const messageOf = (seq) => session.deriveEventMessage(session.eventAt(seq))
  const input = buildSummarizationInput(session, [4, 5, 6])
  assert.deepEqual(input.tools, tools)
  // What DSH's own summarizer is handed: the head, then the span alone.
  assert.deepEqual(input.messages, [messageOf(1), messageOf(4), messageOf(5), messageOf(6)])
  // The replay is what the conversation sent up to the span's end, the span last.
  assert.deepEqual(input.replay, [1, 2, 3, 4, 5, 6].map(messageOf))
  assert.deepEqual(input.replay.slice(-3), input.messages.slice(1))
  // Where the span starts inside it.
  assert.equal(input.spanAt, 3)
  assert.equal(input.endSeq, 6)
  // A span that ends with the surface replays all of it.
  assert.equal(buildSummarizationInput(session, [6, 7]).spanAt, 5)
  assert.deepEqual(buildSummarizationInput(session, [6, 7]).replay, [1, 2, 3, 4, 5, 6, 7].map(messageOf))
  // An end that is not on the surface, or seqs out of surface order: nothing to
  // re-send, the span goes alone.
  assert.equal('replay' in buildSummarizationInput(session, [6, 99]), false)
  assert.equal('replay' in buildSummarizationInput(session, [5, 4]), false)
  assert.equal('spanAt' in buildSummarizationInput(session, [5, 4]), false)
  // No tool schemas in the header: the request names none.
  const bare = buildSummarizationInput(sessionOf({ count: 4, tokens: 50 }), [2, 3])
  assert.equal('tools' in bare, false)
  assert.equal(bare.replay.length, 3)
})

test('a span is replayed only when it can be told apart inside the replay', () => {
  const span = leading.slice(-2)
  const at = (replay, start) => ({ messages: replay.slice(start), replay, spanAt: start })
  // The span opens where its first message does, and nowhere else in the replay.
  assert.deepEqual(spanOpening(leading, 3), { quote: 'turn two', kind: 'only' })
  assert.deepEqual(replayedPrefix(at(leading, 3)), { messages: leading, opening: { quote: 'turn two', kind: 'only' } })
  // A later message that opens the same way (a file read again) is not where the span starts.
  assert.equal(spanOpening([...leading, text('user', 'turn two once more')], 3).kind, 'first')
  // An earlier one is not either: the span starts at the last that opens so.
  const earlier = [leading[0], text('user', 'turn two, older'), ...leading.slice(1)]
  assert.deepEqual(spanOpening(earlier, 4), { quote: 'turn two', kind: 'last' })
  assert.deepEqual(replayedPrefix(at(earlier, 4)), { messages: earlier, opening: { quote: 'turn two', kind: 'last' } })
  // With such messages on both sides the start is in doubt: the span goes alone.
  const both = [...earlier, text('user', 'turn two once more')]
  assert.equal(spanOpening(both, 4), undefined)
  assert.equal(replayedPrefix(at(both, 4)), null)
  // A first message with nothing to quote cannot be pointed at.
  const silent = { role: 'assistant', content: [] }
  assert.equal(replayedPrefix(at([leading[0], silent], 1)), null)
  // Nothing was built to replay, or the span's place in it is not a message's.
  assert.equal(replayedPrefix({ messages: span }), null)
  assert.equal(replayedPrefix(at(leading, 5)), null)
  assert.equal(replayedPrefix(at(leading, -1)), null)
  // A long opening is cut and flattened: one line of the instruction.
  const long = [text('system', 'sys'), text('user', 'first line\n   second line\n   third')]
  assert.deepEqual(spanOpening(long, 1, 20), { quote: 'first line second', kind: 'only' })
  // A span that opens on a tool call is pointed at by the call.
  const call = { role: 'assistant', content: [{ type: 'tool-call', name: 'read', arguments: '{"file_path":"a"}' }] }
  assert.equal(messageText(call), 'read {"file_path":"a"}')
  assert.equal(messageText({ role: 'assistant', content: [{ type: 'tool-call', name: 'read', arguments: { file_path: 'a' } }] }), 'read {"file_path":"a"}')
  assert.deepEqual(spanOpening([leading[0], call], 1), { quote: 'read {"file_path":"a"}', kind: 'only' })
})

test("the summary request replays the conversation's prefix on its own route and delimits the span in its instruction", async () => {
  const span = leading.slice(-2)
  const input = { tools: [{ type: 'function', name: 'read', parameters: { type: 'object' } }], messages: span, replay: leading, spanAt: 3 }
  const run = async (config, agent, options, sent = input, meter = undefined) => {
    const seen = []
    const ctx = { llm: { stream: async function*(options_) { seen.push(options_); yield { type: 'text-delta', index: 0, delta: 'ok' }; yield { type: 'finish', reason: { kind: 'stop' } } } }, ...meter === undefined ? {} : { tokenMeter: meter } }
    await summarizeWithSpec(llm, ctx, config, sent, agent, undefined, options)
    return { sent: seen[0].messages.slice(0, -1), instruction: seen[0].messages.at(-1).content[0].text }
  }
  const agentOf = (config) => ({ session: { id: 's1', toolHistory: () => [], requestHeader: () => ({ config }) }, options: {} })
  const routed = { provider: 'p', model: 'm' }
  // The conversation's own route: the request is the conversation's prefix, the span last, and the instruction says where the span opens.
  const own = await run({ maxTokens: 8000 }, agentOf(routed), { labels: ['t-2 two'] })
  assert.deepEqual(own.sent, leading)
  assert.match(own.instruction, /begins with the message that opens with: "turn two"/)
  assert.match(own.instruction, /covers one taskline unit: t-2 two/)
  // A checkpoint before the span stays out: only one inside it is folded again.
  assert.match(own.instruction, /inside the span is a PRIOR checkpoint folded again/)
  assert.doesNotMatch(own.instruction, /already contains/)
  // A later message that opens the same way: the span starts at the FIRST one that does.
  const again = [...leading, text('user', 'turn two once more')]
  const repeated = await run({ maxTokens: 8000 }, agentOf(routed), { labels: ['t-2 two'] }, { messages: span, replay: again, spanAt: 3 })
  assert.deepEqual(repeated.sent, again)
  assert.match(repeated.instruction, /begins with the FIRST message that opens with: "turn two"/)
  // A dedicated summarization model has never seen the conversation: the span goes alone, as before.
  const dedicated = await run({ summarizationProvider: 'summary-p', summarizationModel: 'summary-m' }, agentOf(routed), { labels: ['t-2 two'] })
  assert.deepEqual(dedicated.sent, span)
  assert.doesNotMatch(dedicated.instruction, /opens with/)
  assert.match(dedicated.instruction, /already contains/)
  // After an overflow the caller keeps the replay off.
  assert.deepEqual((await run({ maxTokens: 8000 }, agentOf(routed), { labels: [], replay: false })).sent, span)
  // The replay may ask for no more output than the conversation's own requests
  // leave room for, plus the tail it leaves out behind the span. With 8,000 for
  // the summary, 4,096 of room and two small nodes of tail, the span goes alone;
  // more room, or a longer tail, takes the replay.
  const nodes = [1, 2, 3, 4, 5]
  const meterOf = (tokens) => ({ measure: () => ({ nodes: nodes.map((seq) => ({ seq, tokens, heuristicTokens: tokens })), totalTokens: nodes.length * tokens }) })
  const onSurface = (maxTokens) => ({ session: { id: 's1', toolHistory: () => [], surface: { nodes }, requestHeader: () => ({ config: { ...routed, maxTokens } }) }, options: {} })
  const placed = { ...input, endSeq: 3 }
  assert.deepEqual((await run({ maxTokens: 8000 }, onSurface(4096), {}, placed, meterOf(100))).sent, span)
  assert.deepEqual((await run({ maxTokens: 8000 }, onSurface(12000), {}, placed, meterOf(100))).sent, leading)
  assert.deepEqual((await run({ maxTokens: 8000 }, onSurface(4096), {}, placed, meterOf(5000))).sent, leading)
  // The tail cannot be read: the span goes alone rather than risk a refused request.
  assert.deepEqual((await run({ maxTokens: 8000 }, onSurface(4096), {}, { ...input, endSeq: 9 }, meterOf(100))).sent, span)
  // Either output cap unknown: nothing to compare.
  assert.deepEqual((await run({}, onSurface(4096), {}, placed, meterOf(100))).sent, leading)
  // The span is delimited even when no unit is named.
  const nameless = await run({ maxTokens: 8000 }, agentOf(routed), { labels: [] })
  assert.deepEqual(nameless.sent, leading)
  assert.match(nameless.instruction, /opens with: "turn two"/)
  assert.doesNotMatch(nameless.instruction, /taskline unit/)
})
