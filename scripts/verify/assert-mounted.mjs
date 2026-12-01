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

const ccrs = taskline.filter((event) => event.op === 'ccr')

const checks = [
  ['taskline tools wrote task records', taskEvents.length >= 2],
  ['large tool results were stored on arrival (ccr records)', ccrs.length > 0],
  ['every committed compaction transaction has a taskline fold record', committed.length === folds.length],
  ['no stock-engine compaction without taskline records', stockTurns.length === 0],
  // Below the hard line only the model folds (ADR 0015): whatever folded here
  // was written by the model or forced past the hard line — never the old gate fallback.
  ['the engine never folds below the hard line (no gate fallback)', folds.every((fold) => fold.by !== 'engine' || fold.trigger === 'pressure' || fold.trigger === 'context-overflow')],
  ['the engine folded by attributed unit (taskId or gap on every fold)', folds.every((fold) => fold.unit !== undefined && (fold.unit.taskId !== undefined || fold.unit.kind === 'gap' || fold.unit.kind === 'summary-group'))],
]
let ok = true
for (const [label, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`)
  ok = ok && passed
}
console.log(`fold records: ${folds.map((fold) => `${fold.unit.id} by ${fold.by}${fold.trigger ? ` (${fold.trigger})` : ''}`).join(', ') || 'none'}`)
process.exit(ok ? 0 : 1)
