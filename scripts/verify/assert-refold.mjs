/**
 * Assert, from a session log, that closed tasks were folded one by one and that
 * their checkpoints were then re-folded as one summary group.
 * Usage: node scripts/verify/assert-refold.mjs <session.v4.jsonl.zstd>
 */
import { execFileSync } from 'node:child_process'

const file = process.argv[2]
if (file === undefined) {
  console.error('usage: assert-refold.mjs <session.v4.jsonl.zstd>')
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
const taskFolds = folds.filter((fold) => fold.unit.kind === 'task')
const groups = folds.filter((fold) => fold.unit.kind === 'summary-group')
const committed = events.filter((event) => event.type === 'compaction/end' && event.data?.error === undefined)

const checks = [
  ['at least three tasks were created and closed explicitly', created.length >= 3 && closed.length === created.length],
  ['at least three closed tasks were folded one by one', taskFolds.length >= 3],
  ['their checkpoints were re-folded as one summary group', groups.length >= 1],
  ['the group covered more than one checkpoint', groups.length > 0 && groups.every((fold) => fold.unit.fromSeq < fold.unit.toSeq)],
  ['every committed compaction transaction has a taskline fold record', committed.length === folds.length],
]
let ok = true
for (const [label, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`)
  ok = ok && passed
}
console.log(`fold records: ${folds.map((fold) => `${fold.unit.id} ${fold.unit.kind} ${fold.unit.fromSeq}-${fold.unit.toSeq} ${fold.tokens}→${fold.afterTokens}`).join(', ')}`)
process.exit(ok ? 0 : 1)
