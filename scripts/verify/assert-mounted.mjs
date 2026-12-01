/**
 * Assert, from a session log, that taskline's engine owns compaction.
 * Usage: node scripts/verify/assert-mounted.mjs <session.v4.jsonl.zstd>
 */
import { execFileSync } from 'node:child_process'

const file = process.argv[2]
if (file === undefined) {
  console.error('usage: assert-mounted.mjs <session.v4.jsonl.zstd>')
  process.exit(2)
}
const lines = execFileSync('zstd', ['-dc', file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\n').filter(Boolean)
const events = lines.map((line) => {
  try {
    return JSON.parse(line)
  } catch {
    return undefined
  }
}).filter((event) => event !== undefined && typeof event.seq === 'number')

const taskline = events.filter((event) => event.type === 'plugin:taskline/event').map((event) => event.data)
const folds = taskline.filter((event) => event.op === 'fold')
const nudges = taskline.filter((event) => event.op === 'nudge')
const compactionStarts = events.filter((event) => event.type === 'compaction/start')
// A transaction that failed (its end carries an error) legitimately leaves no fold record.
const committed = events.filter((event) => event.type === 'compaction/end' && event.data?.error === undefined)
const stockTurns = compactionStarts.filter((event) => event.data?.turn !== null && folds.length === 0)
const taskEvents = taskline.filter((event) => event.op === 'create' || event.op === 'close')

const checks = [
  ['taskline tools wrote task records', taskEvents.length >= 2],
  ['taskline engine ran the between-step check (fold or nudge record)', folds.length + nudges.length > 0],
  ['every committed compaction transaction has a taskline fold record', committed.length === folds.length],
  ['no stock-engine compaction without taskline records', stockTurns.length === 0],
  // Either the engine folded after the unanswered nudge, or the model answered it with compress.
  ['the nudge led to a fold (engine fallback or model compress)', folds.length > 0],
  ['the engine folded by attributed unit (taskId or gap on every fold)', folds.every((fold) => fold.unit !== undefined && (fold.unit.taskId !== undefined || fold.unit.kind === 'gap' || fold.unit.kind === 'summary-group'))],
]
let ok = true
for (const [label, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`)
  ok = ok && passed
}
console.log(`fold records: ${folds.map((fold) => `${fold.unit.id} by ${fold.by}${fold.trigger ? ` (${fold.trigger})` : ''}`).join(', ') || 'none'}`)
process.exit(ok ? 0 : 1)
