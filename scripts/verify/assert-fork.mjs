/**
 * Assert, from a forked session's log, that the open task was inherited and marked.
 * Usage: node scripts/verify/assert-fork.mjs <child session.v4.jsonl.zstd>
 */
import { execFileSync } from 'node:child_process'

const file = process.argv[2]
if (file === undefined) {
  console.error('usage: assert-fork.mjs <session.v4.jsonl.zstd>')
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

const seed = events.find((event) => event.type === 'session/end-seed' && event.data?.inherited === true)
const taskline = events.filter((event) => event.type === 'plugin:taskline/event').map((event) => ({ seq: event.seq, ...event.data }))
const afterSeed = (event) => seed !== undefined && event.seq > seed.seq
const creates = taskline.filter((event) => event.op === 'create')
const ownCreates = events.filter((event) => event.type === 'plugin:taskline/event' && afterSeed(event) && event.data?.op === 'create')
const forks = taskline.filter((event) => event.op === 'fork')
const openAtSeed = creates.filter((event) => seed === undefined || event.seq < seed.seq && !taskline.some((other) => other.op === 'close' && other.task.id === event.task.id))

const checks = [
  ['the session is a fork (inherited prefix marker present)', seed !== undefined],
  ['an open task was inherited from the parent', openAtSeed.length === 1],
  ['the child did not re-create the task', ownCreates.length === 0],
  ['the fork record names the inherited open task', forks.length === 1 && forks[0].inheritedOpenIds.includes(openAtSeed[0]?.task.id)],
]
let ok = true
for (const [label, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`)
  ok = ok && passed
}
console.log(`fork record: ${JSON.stringify(forks[0] ?? null)}`)
process.exit(ok ? 0 : 1)
