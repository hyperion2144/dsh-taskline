/**
 * Assert, from a session log, that an oversized open task was partially folded
 * by closed turns and stayed open.
 * Usage: node scripts/verify/assert-partial.mjs <session.v4.jsonl.zstd>
 */
import { execFileSync } from 'node:child_process'

const file = process.argv[2]
if (file === undefined) {
  console.error('usage: assert-partial.mjs <session.v4.jsonl.zstd>')
  process.exit(2)
}
const events = execFileSync('zstd', ['-dc', file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .split('\n').filter(Boolean)
  .map((line) => {
    try {
      return JSON.parse(line)
    } catch {
      return undefined
    }
  })
  .filter((event) => event !== undefined && typeof event.seq === 'number')

const taskline = events.filter((event) => event.type === 'plugin:taskline/event').map((event) => event.data)
const created = taskline.filter((event) => event.op === 'create')
const closed = taskline.filter((event) => event.op === 'close')
const folds = taskline.filter((event) => event.op === 'fold')
const partial = folds.filter((fold) => fold.unit.kind === 'task-partial')
const committed = events.filter((event) => event.type === 'compaction/end' && event.data?.error === undefined)
const byEngine = folds.filter((fold) => fold.by === 'engine')

const checks = [
  ['a task was created and never closed', created.length === 1 && closed.length === 0],
  ['the open task was partially folded by closed turns', partial.length >= 1 && partial.every((fold) => fold.unit.taskId === created[0]?.task.id)],
  ['the folds came from the engine (automatic path)', byEngine.length === folds.length && folds.length > 0],
  ['every committed compaction transaction has a taskline fold record', committed.length === folds.length],
]
let ok = true
for (const [label, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`)
  ok = ok && passed
}
console.log(`fold records: ${folds.map((fold) => `${fold.unit.id} ${fold.unit.kind} ${fold.tokens}→${fold.afterTokens}`).join(', ') || 'none'}`)
process.exit(ok ? 0 : 1)
