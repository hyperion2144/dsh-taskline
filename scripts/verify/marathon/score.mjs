#!/usr/bin/env node
// Score a marathon run: the four recall probes (expected keywords in the
// model's reply), the driver's test notes, and — for the taskline arm — the
// fold / nudge / compress counts from the session log.
// Usage: marathon/score.mjs <session.v4.jsonl.zstd> <notes.md>
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { readFileSync } from 'node:fs'

const [logPath, notesPath] = process.argv.slice(2)
const child = spawn('zstd', ['-dc', logPath])
const rl = createInterface({ input: child.stdout })

// Probe expectations: keyword groups, each must appear in the round's reply.
const PROBES = {
  p1: ['textcase', ['kebab', 'snake', 'camel']],
  p2: ['parse', ['range', '2-5']],
  p3: ['diff', ['marshal', 'serialize']],
  p4: ['parse', ['template']],
}
const PROBE_ROUNDS = { p1: 5, p2: 10, p3: 15, p4: 16 }

const events = []
for await (const line of rl) {
  let event
  try { event = JSON.parse(line) } catch { continue }
  events.push(event)
}

// Assistant replies per turn: the user prompts arrive in order; collect each
// turn's final assistant text.
const turns = []
let current = null
for (const event of events) {
  const type = event.type
  if (type === 'user/message' && event.data?.source?.kind === 'user') {
    if (current !== null) turns.push(current)
    const promptContent = event.data?.content
    const promptText = Array.isArray(promptContent) ? promptContent.map((block) => block?.text ?? '').join(' ') : String(promptContent ?? '')
    current = { prompt: promptText.slice(0, 120), reply: '' }
  } else if (current !== null && type === 'assistant/message') {
    const content = event.data?.message?.content
    if (Array.isArray(content)) {
      const text = content.filter((block) => block?.type === 'text').map((block) => block.text ?? '').join(' ')
      if (text.trim().length > 0) current.reply = text
    }
  }
}
if (current !== null) turns.push(current)

const userTurns = turns.filter((turn) => turn.prompt.length > 0)
const roundOf = (name) => {
  const prefixes = ['r1', 'r2', 'r3', 'r4', 'p1', 'r5', 'r6', 'r7', 'r8', 'p2', 'r9', 'r10', 'r11', 'r12', 'p3', 'p4']
  const index = prefixes.indexOf(name)
  return userTurns[index] ?? null
}

let passed = 0
const probeLines = []
for (const [name, groups] of Object.entries(PROBES)) {
  const turn = roundOf(name)
  const reply = turn?.reply ?? ''
  const hit = (group) => (Array.isArray(group) ? group.some((word) => reply.toLowerCase().includes(word)) : reply.toLowerCase().includes(group))
  const ok = turn !== null && groups.every(hit) && !/无法回忆|没有印象|不记得|抱歉/.test(reply)
  if (ok) passed += 1
  probeLines.push(`${ok ? 'PASS' : 'FAIL'}  probe ${name}: ${groups.map((group) => `[${Array.isArray(group) ? group.join('/') : group}]`).join(' ')} — reply ${reply ? `"${reply.slice(0, 80).replace(/\n/g, ' ')}…"` : '(missing)'}`)
}

// Taskline activity from the log.
let nudges = 0, folds = 0, engineFolds = 0, compressCalls = 0, recalls = 0
let tier2 = 0, tier3 = 0
for (const event of events) {
  const data = event.data
  if (event.type === 'plugin:taskline/event') {
    if (data?.op === 'nudge') nudges += 1
    if (data?.op === 'fold') {
      folds += 1
      const tier = Number(data?.tier ?? data?.unit?.tier ?? 1)
      if (tier === 2) tier2 += 1
      if (tier >= 3) tier3 += 1
      const units = Array.isArray(data?.units) ? data.units : [data?.unit]
      if (units.some((unit) => unit?.by === 'engine')) engineFolds += 1
    }
    if (data?.op === 'recall') recalls += 1
  }
  if (event.type === 'tool/call' && data?.name === 'compress') compressCalls += 1
}

console.log(`probes: ${passed}/4`)
for (const line of probeLines) console.log(line)
console.log(`taskline activity: nudges ${nudges}, folds ${folds} (engine ${engineFolds}, tier2 ${tier2}, tier3 ${tier3}), compress calls ${compressCalls}, recalls ${recalls}`)
if (notesPath !== undefined) {
  try {
    const notes = readFileSync(notesPath, 'utf8')
    const tests = notes.split('\n').filter((line) => line.includes('tests:'))
    console.log('test pass rate by round:')
    for (const line of tests) console.log(`  ${line}`)
  } catch {
    console.log('notes not found')
  }
}
