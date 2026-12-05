// Cache-hit report from a session log: per request, the provider's cached input
// tokens over input tokens, bucketed by the context size the request carried.
// Usage: node scripts/verify/cache-bench-report.mjs <session.v4.jsonl.zstd> [engine]
import { execFileSync } from 'node:child_process'

const [, , file, engine = 'taskline'] = process.argv
if (file === undefined) {
  console.error('usage: cache-bench-report.mjs <session.v4.jsonl.zstd> [engine]')
  process.exit(2)
}
const text = execFileSync('zstd', ['-dc', file], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
const events = text.split('\n').filter((line) => line.trim() !== '').map((line) => { try { return JSON.parse(line) } catch { return null } }).filter((event) => event !== null)

const BUCKETS = [[0, 250_000, '<250k'], [250_000, 500_000, '250–500k'], [500_000, 750_000, '500–750k'], [750_000, 1_000_000, '750k–1M'], [1_000_000, Infinity, '>1M']]
const requests = []
let folds = 0
let stockCompactions = 0
let outputTokens = 0
let toolResultChars = 0
let firstFoldAt = null
for (const event of events) {
  const data = event.data ?? {}
  if (event.type === 'assistant/message' && data.usage !== undefined) {
    const usage = data.usage
    // The adapter reports inputTokens as the UNcached part; the prompt is input + cached.
    const cached = usage.cacheReadTokens ?? 0
    requests.push({ seq: event.seq, prompt: (usage.inputTokens ?? 0) + cached, cached, output: usage.outputTokens ?? 0 })
    outputTokens += usage.outputTokens ?? 0
  } else if (event.type === 'tool/result') {
    const content = data.message?.content
    if (Array.isArray(content)) for (const part of content) if (part?.type === 'text') toolResultChars += part.text.length
  } else if (event.type === 'plugin:taskline/event' && data.op === 'fold') {
    folds += 1
    if (firstFoldAt === null) firstFoldAt = requests.at(-1)?.prompt ?? null
  } else if (event.type === 'compaction/end' && data.error === undefined) {
    stockCompactions += 1
  }
}
const sum = (list, key) => list.reduce((total, item) => total + item[key], 0)
const pct = (part, whole) => (whole === 0 ? 'n/a' : `${((part / whole) * 100).toFixed(1)}%`)
const k = (value) => (value >= 1_000_000 ? `${(value / 1_000_000).toFixed(2)}M` : `${Math.round(value / 1000)}k`)

console.log(`engine: ${engine}`)
console.log(`requests: ${requests.length}, output tokens: ${k(outputTokens)}, tool result chars: ${k(toolResultChars)}`)
console.log(`compactions: ${engine === 'taskline' ? `taskline folds ${folds}` : `stock ${stockCompactions}`}${folds > 0 ? ` (first fold at ${k(firstFoldAt ?? 0)} context)` : ''}`)
console.log(`max context reached: ${k(Math.max(0, ...requests.map((item) => item.prompt)))}`)
console.log('')
console.log('| context per request | requests | input tokens | cached | hit rate |')
console.log('|---|---|---|---|---|')
for (const [low, high, label] of BUCKETS) {
  const inBucket = requests.filter((item) => item.prompt >= low && item.prompt < high)
  if (inBucket.length === 0) continue
  const input = sum(inBucket, 'prompt')
  const cached = sum(inBucket, 'cached')
  console.log(`| ${label} | ${inBucket.length} | ${k(input)} | ${k(cached)} | ${pct(cached, input)} |`)
}
const input = sum(requests, 'prompt')
const cached = sum(requests, 'cached')
console.log(`| **all** | ${requests.length} | ${k(input)} | ${k(cached)} | **${pct(cached, input)}** |`)
console.log('')
// Requests that missed: where the prefix changed (after a fold) or the first request of a session.
const misses = requests.filter((item) => item.cached < item.prompt * 0.5)
console.log(`requests below 50% hit: ${misses.length}${misses.length === 0 ? '' : ` (seq ${misses.slice(0, 12).map((item) => item.seq).join(', ')}${misses.length > 12 ? ', …' : ''})`}`)
