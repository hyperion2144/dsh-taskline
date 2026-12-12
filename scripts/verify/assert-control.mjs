/**
 * Assert the sidebar's pause and continue from the session log (ADR 0011), after
 * `web-control.mjs`:
 *   node scripts/verify/assert-control.mjs <session.v4.jsonl.zstd>
 * A pause clicked while the agent runs is a request the agent applies after its
 * current step — and, with nothing else asked for, ends the turn there. A continue
 * clicked while it is idle opens a turn of its own, and the agent activates the task.
 */
import { execFileSync } from 'node:child_process'

const file = process.argv[2]
if (!file) { console.error('usage: assert-control.mjs <session.v4.jsonl.zstd>'); process.exit(2) }
const events = execFileSync('zstd', ['-dc', file], { encoding: 'utf8', maxBuffer: 1 << 30 })
  .split('\n').filter(Boolean).map((line) => { try { return JSON.parse(line) } catch { return undefined } })
  .filter((event) => event !== undefined && typeof event.seq === 'number')
const at = (seq) => events.findIndex((event) => event.seq === seq)
const taskline = events.filter((event) => event.type === 'plugin:taskline/event').map((event) => ({ ...event.data, seq: event.seq }))
const textOf = (event) => {
  const content = event?.data?.message?.content ?? event?.data?.content
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content.map((block) => (block?.type === 'text' ? String(block.text ?? '') : '')).join('\n')
}
const pause = taskline.find((event) => event.op === 'request' && event.action === 'pause')
const pauseDelivery = pause === undefined ? undefined : taskline.find((event) => event.op === 'request-delivery' && event.requestAt === pause.atSeq)
const pauseMessage = pause === undefined ? undefined : events.find((event) => event.seq > pause.seq && event.type === 'user/message' && /任务控制|task controls/i.test(textOf(event)))
const pausedPatch = pause === undefined ? undefined : taskline.find((event) => event.op === 'patch' && event.id === pause.id && event.changes?.status === 'paused' && event.seq > pause.seq)
const turnEndAfterPause = pausedPatch === undefined ? undefined : events.find((event) => event.seq > pausedPatch.seq && event.type === 'turn/end')
// Reads after the pause landed, before the turn ended: the agent went on working.
const readsAfterPause = pausedPatch === undefined ? [] : events.filter((event) => event.type === 'tool/call' && event.data?.name === 'read' && event.seq > pausedPatch.seq && turnEndAfterPause !== undefined && event.seq < turnEndAfterPause.seq)
const resume = taskline.find((event) => event.op === 'request' && event.action === 'resume')
const resumeDelivery = resume === undefined ? undefined : taskline.find((event) => event.op === 'request-delivery' && event.requestAt === resume.atSeq)
const turnStartAfterResume = resume === undefined ? undefined : events.find((event) => event.seq > resume.seq && event.type === 'turn/start')
const idleAtResume = resume === undefined ? false : (() => {
  const ends = events.filter((event) => event.type === 'turn/end' && event.seq < resume.seq)
  const starts = events.filter((event) => event.type === 'turn/start' && event.seq < resume.seq)
  return ends.length >= starts.length
})()
const resumedPatch = resume === undefined ? undefined : taskline.find((event) => event.op === 'patch' && event.id === resume.id && event.changes?.status === 'active' && event.seq > resume.seq)
const checks = [
  ['the pause was recorded as a request from the sidebar, and handed to the agent', pause !== undefined && pause.source === 'sidebar' && pauseDelivery?.delivery === 'accepted'],
  ['the agent read it as a message of its own (steering while it ran)', pauseMessage !== undefined],
  ['the agent paused the task itself, after the request', pausedPatch !== undefined && pausedPatch.source !== 'sidebar'],
  ['the turn ended after the pause, with no read step in between', turnEndAfterPause !== undefined && readsAfterPause.length === 0],
  ['the continue was recorded while the agent was idle, and opened a turn of its own', resume !== undefined && resumeDelivery?.delivery === 'accepted' && idleAtResume && turnStartAfterResume !== undefined],
  ['the agent activated the task after the continue', resumedPatch !== undefined && resumedPatch.source !== 'sidebar'],
]
let ok = true
for (const [label, passed] of checks) { console.log(`${passed ? 'PASS' : 'FAIL'}  ${label}`); ok = ok && passed }
console.log(`pause request seq ${pause?.seq ?? 'none'} → message ${pauseMessage?.seq ?? 'none'} → paused ${pausedPatch?.seq ?? 'none'} → turn end ${turnEndAfterPause?.seq ?? 'none'}; reads in between: ${readsAfterPause.length}`)
console.log(`resume request seq ${resume?.seq ?? 'none'} (idle: ${idleAtResume}) → turn start ${turnStartAfterResume?.seq ?? 'none'} → active ${resumedPatch?.seq ?? 'none'}`)
if (!ok) process.exit(1)
