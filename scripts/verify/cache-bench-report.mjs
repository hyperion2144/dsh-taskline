// Benchmark report from a session log: the provider's prompt-cache hit rate per
// request, bucketed by the context size the request carried, and the cost of the
// whole session at the model's published per-million-token prices.
// Usage: node scripts/verify/cache-bench-report.mjs <session.v4.jsonl.zstd> [engine] [--json <out.json>]
// The session log records, per request, three DISJOINT counts: `inputTokens` is
// the uncached input, `cacheReadTokens` the cached input, `outputTokens` the
// output (reasoning included). Cost = sum(count × price) over the three.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

// `engine` labels the run: `taskline` (default thresholds), `taskline-soft<ratio>`
// (cache-bench.sh with a soft ratio) or `stock`.
const [, , file, engine = 'taskline'] = process.argv
const isTaskline = engine.startsWith('taskline')
if (file === undefined) {
  console.error('usage: cache-bench-report.mjs <session.v4.jsonl.zstd> [engine] [--json <out.json>]')
  process.exit(2)
}
const text = execFileSync('zstd', ['-dc', file], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
const events = text.split('\n').filter((line) => line.trim() !== '').map((line) => { try { return JSON.parse(line) } catch { return null } }).filter((event) => event !== null)

const BUCKETS = [[0, 250_000, '<250k'], [250_000, 500_000, '250–500k'], [500_000, 750_000, '500–750k'], [750_000, 1_000_000, '750k–1M'], [1_000_000, Infinity, '>1M']]

// Yuan per million tokens, from the provider's published price list. A missing
// cache-write price is 0 (the provider bills none for these models).
// Override with PRICE_MODEL=<id> when the benchmark ran on another model.
// Sources: https://platform.minimaxi.com/docs/guides/pricing (read 2026-12-07);
// https://api-docs.deepseek.com/zh-cn/quick_start/pricing (read 2026-12-09, peak-hour
// rates: the cache hit costs a fiftieth of a miss and the output four times one).
export const PRICES = Object.freeze({
  'MiniMax-M3.1-Flash': Object.freeze({ input: 1.0, output: 4.0, cacheRead: 0.1, cacheWrite: 0 }),
  'MiniMax-M4': Object.freeze({ input: 5.0, output: 20.0, cacheRead: 0.3, cacheWrite: 0 }),
  'deepseek/deepseek-v4.1-flash': Object.freeze({ input: 2.0, output: 8.0, cacheRead: 0.04, cacheWrite: 0 }),
})
// The route names its model; a run on it is priced as that model.
const ROUTE_MODEL = { minimax: 'MiniMax-M3.1-Flash', commandcode: 'deepseek/deepseek-v4.1-flash' }
const pricedAs = process.env.PRICE_MODEL ?? ROUTE_MODEL[process.env.ROUTE ?? 'minimax'] ?? 'MiniMax-M3.1-Flash'
const price = PRICES[pricedAs]
if (price === undefined) {
  console.error(`unknown model for pricing: ${process.env.PRICE_MODEL}; known: ${Object.keys(PRICES).join(', ')}`)
  process.exit(2)
}
const MILLION = 1_000_000

const requests = []
// The summarizer's own requests (compaction/summary): billed apart from the
// conversation, by the stock engine and by taskline alike — part of what a fold costs.
const side = []
let folds = 0
let modelFolds = 0
let engineFolds = 0
let stockCompactions = 0
let toolResultChars = 0
let nudges = 0
let turns = 0
let failedTurns = 0
let compressCalls = 0
let firstFoldAt = null
let prunes = 0
for (const event of events) {
  const data = event.data ?? {}
  if (event.type === 'assistant/message' && data.usage !== undefined) {
    const usage = data.usage
    // The adapter reports inputTokens as the UNcached part; the prompt is input + cached.
    const cached = usage.cacheReadTokens ?? 0
    requests.push({ seq: event.seq, input: usage.inputTokens ?? 0, cached, cacheWrite: usage.cacheWriteTokens ?? 0, output: usage.outputTokens ?? 0 })
  } else if (event.type === 'compaction/summary' && data.usage !== undefined) {
    const usage = data.usage
    side.push({ seq: event.seq, input: usage.inputTokens ?? 0, cached: usage.cacheReadTokens ?? 0, cacheWrite: usage.cacheWriteTokens ?? 0, output: usage.outputTokens ?? 0 })
  } else if (event.type === 'tool/result') {
    const content = data.message?.content
    if (Array.isArray(content)) for (const part of content) if (part?.type === 'text') toolResultChars += part.text.length
  } else if (event.type === 'plugin:taskline/event' && data.op === 'fold') {
    folds += 1
    if (data.by === 'model') modelFolds += 1
    else engineFolds += 1
    if (firstFoldAt === null) {
      const last = requests.at(-1)
      firstFoldAt = last === undefined ? null : last.input + last.cached + last.cacheWrite
    }
  } else if (event.type === 'compaction/end' && data.error === undefined) {
    stockCompactions += 1
  } else if (event.type === 'plugin:taskline/event' && data.op === 'nudge') {
    nudges += 1
  } else if (event.type === 'plugin:taskline/event' && data.op === 'prune') {
    prunes += 1
  } else if (event.type === 'turn/end') {
    turns += 1
    if (data.reason?.kind !== 'completed') failedTurns += 1
  } else if (event.type === 'tool/call' && data.name === 'compress') {
    compressCalls += 1
  }
}
const sum = (list, key) => list.reduce((total, item) => total + item[key], 0)
const pct = (part, whole) => (whole === 0 ? 'n/a' : `${((part / whole) * 100).toFixed(1)}%`)
const k = (value) => (value >= 1_000_000 ? `${(value / 1_000_000).toFixed(2)}M` : `${Math.round(value / 1000)}k`)
const money = (value) => (value >= 100 ? value.toFixed(0) : value.toFixed(2))

const promptOf = (item) => item.input + item.cached + item.cacheWrite
const priced = requests.map((item) => ({ ...item, prompt: promptOf(item) }))
const yuan = (tokens, unit) => (tokens * unit) / MILLION
const totalInput = sum(priced, 'input')
const totalCached = sum(priced, 'cached')
const totalCacheWrite = sum(priced, 'cacheWrite')
const outputTokens = sum(priced, 'output')
const sideInput = sum(side, 'input')
const sideCached = sum(side, 'cached')
const sideCacheWrite = sum(side, 'cacheWrite')
const sideOutput = sum(side, 'output')
// What the same run would have cost with no cache hit at all, the summarizer's requests included.
const noCacheCost = yuan(totalInput + totalCached + totalCacheWrite + sideInput + sideCached + sideCacheWrite, price.input) + yuan(outputTokens + sideOutput, price.output)
const inputCostOf = (list) => yuan(sum(list, 'input'), price.input) + yuan(sum(list, 'cached'), price.cacheRead) + yuan(sum(list, 'cacheWrite'), price.cacheWrite)
const cost = {
  input: yuan(totalInput, price.input),
  cached: yuan(totalCached, price.cacheRead),
  cacheWrite: yuan(totalCacheWrite, price.cacheWrite),
  output: yuan(outputTokens, price.output),
}
cost.total = cost.input + cost.cached + cost.cacheWrite + cost.output
cost.inputSide = cost.input + cost.cached + cost.cacheWrite

// The summarizer's requests are billed like any other, on both engines.
cost.side = yuan(sideInput, price.input) + yuan(sideCached, price.cacheRead) + yuan(sideCacheWrite, price.cacheWrite) + yuan(sideOutput, price.output)
cost.total += cost.side
console.log(`engine: ${engine}`)
console.log(`priced as: ${pricedAs} — input ${price.input} / cached ${price.cacheRead} / cache write ${price.cacheWrite} / output ${price.output} yuan per M tokens`)
console.log(`requests: ${priced.length}${side.length > 0 ? ` (+${side.length} summary requests, ${k(sideInput + sideCached + sideCacheWrite + sideOutput)} tokens)` : ''}, turns: ${turns}${failedTurns > 0 ? ` (${failedTurns} ended early)` : ''}, output tokens: ${k(outputTokens)}, tool result chars: ${k(toolResultChars)}`)
console.log(`compactions: ${isTaskline ? `taskline folds ${folds} (model ${modelFolds}, engine ${engineFolds}; compress calls ${compressCalls}), prunes ${prunes}, nudges ${nudges}` : `stock ${stockCompactions} (summary requests ${side.length})`}${folds > 0 ? ` (first fold at ${k(firstFoldAt ?? 0)} context)` : ''}`)
console.log(`max context reached: ${k(Math.max(0, ...priced.map((item) => item.prompt)))}`)
console.log('')
console.log('| context per request | requests | input tokens | cached | hit rate | input cost (yuan) |')
console.log('|---|---|---|---|---|---|')
for (const [low, high, label] of BUCKETS) {
  const inBucket = priced.filter((item) => item.prompt >= low && item.prompt < high)
  if (inBucket.length === 0) continue
  console.log(`| ${label} | ${inBucket.length} | ${k(sum(inBucket, 'prompt'))} | ${k(sum(inBucket, 'cached'))} | ${pct(sum(inBucket, 'cached'), sum(inBucket, 'prompt'))} | ${inputCostOf(inBucket).toFixed(2)} |`)
}
console.log(`| **all** | ${priced.length} | ${k(sum(priced, 'prompt'))} | ${k(totalCached)} | **${pct(totalCached, sum(priced, 'prompt'))}** | **${cost.inputSide.toFixed(2)}** |`)
console.log('')
console.log('| cost | tokens | yuan |')
console.log('|---|---|---|')
console.log(`| uncached input | ${k(totalInput)} | ${money(cost.input)} |`)
if (price.cacheWrite > 0) console.log(`| cache write | ${k(totalCacheWrite)} | ${money(cost.cacheWrite)} |`)
console.log(`| cached input | ${k(totalCached)} | ${money(cost.cached)} |`)
console.log(`| output (reasoning included) | ${k(outputTokens)} | ${money(cost.output)} |`)
console.log(`| summary requests (side) | ${k(sideInput + sideCached + sideCacheWrite + sideOutput)} | ${money(cost.side)} |`)
console.log(`| **total** | ${k(totalInput + totalCached + totalCacheWrite + outputTokens + sideInput + sideCached + sideCacheWrite + sideOutput)} | **${money(cost.total)}** |`)
console.log(`| same run with no cache hit | ${k(totalInput + totalCached + totalCacheWrite + outputTokens)} | ${money(noCacheCost)} |`)
console.log('')
// Requests that missed: where the prefix changed (after a fold) or the first request of a session.
const misses = priced.filter((item) => item.cached < item.prompt * 0.5)
console.log(`requests below 50% hit: ${misses.length}${misses.length === 0 ? '' : ` (seq ${misses.slice(0, 12).map((item) => item.seq).join(', ')}${misses.length > 12 ? ', …' : ''})`}`)

const jsonAt = process.argv.indexOf('--json')
if (jsonAt !== -1 && process.argv[jsonAt + 1] !== undefined) {
  writeFileSync(process.argv[jsonAt + 1], `${JSON.stringify({ engine, model: pricedAs, price, requests: priced, folds, modelFolds, engineFolds, compressCalls, nudges, prunes, turns, failedTurns, stockCompactions, toolResultChars, sideRequests: side.length, side, cost, noCacheCost }, null, 2)}\n`)
}
