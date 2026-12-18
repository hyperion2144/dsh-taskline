#!/usr/bin/env node
// Timeline trial judge (ADR timeline §7 first step).
// Reads one session log (session.v4.jsonl.zstd, decompressed on stdin) and
// reports the tool-call order, the violations the discipline layer forbids,
// and the task intervals derived from taskline's own event records.
//
//   zstd -dc <session.v4.jsonl.zstd> | node scripts/verify/timeline-trial.mjs
//
// Violations checked (ADR timeline §6.3 layer 3, enforced by the guard on
// timeline_tasks; task_tasks runs unguarded on purpose — the trial measures
// how often the model needs the guard):
//   V1 batch-done      one call finishes several tasks
//   V2 unstarted-done  a task goes pending -> done without ever being active
//   V3 born-done       a task is created as done
//   V4 multi-active    a second task turns active while one is still active
//                      (no paused in between)
//   V5 done-no-note    a finish call without a note (discipline text)
// Intervals: from plugin:taskline/event create/close records (atSeq), with
// cross-check against the state machine.

import { createInterface } from 'node:readline'

const rl = createInterface({ input: process.stdin })
const events = []
for await (const line of rl) {
  let e
  try { e = JSON.parse(line) } catch { continue }
  events.push(e)
}

const calls = []
const tlEvents = []
for (const e of events) {
  if (e.type === 'tool/call') {
    // tool/call arguments arrive as a JSON string; parse once.
    let raw = e.data?.arguments ?? e.data?.input ?? {}
    if (typeof raw === 'string') { try { raw = JSON.parse(raw) } catch { raw = {} } }
    calls.push({ seq: e.seq, tool: e.data?.tool ?? e.data?.name, args: raw })
  } else if (e.type === 'plugin:taskline/event') {
    tlEvents.push({ seq: e.seq, op: e.data?.op, data: e.data })
  }
}

// Parent links from the create records: a parent active together with its own
// child is not a violation (the guard's rule counts leaves only — a group's
// active status is derived from its children).
const parentOf = new Map()
for (const ev of tlEvents) {
  const task = ev.data?.task
  if (task?.id && task?.parentTaskId) parentOf.set(task.id, task.parentTaskId)
}
for (const c of calls) {
  const args = c.args ?? {}
  if (Array.isArray(args.patches)) {
    for (const p of args.patches) {
      if (p.id && p.parentTaskId) parentOf.set(p.id, p.parentTaskId)
      if (p.id && p.parent) parentOf.set(p.id, p.parent)
    }
  }
  if (Array.isArray(args.tasks)) {
    const walk = (nodes, parent) => {
      for (const nd of nodes) {
        if (nd?.id) { if (parent) parentOf.set(nd.id, parent); walk(nd.children ?? [], nd.id) }
      }
    }
    walk(args.tasks, null)
  }
}
const related = (a, b) => parentOf.get(a) === b || parentOf.get(b) === a
// ---- state machine over task mutations (tool calls) ----
const violations = []
const state = new Map() // id -> 'pending' | 'active' | 'done' | 'paused' | 'retired'
const intervals = new Map() // id -> [{start, end|null}]
const taskOrder = []

// One state machine for every call shape (ADR timeline §6.3): task_tasks
// patches, the nested tree the timeline tools carry, and the single-task
// timeline_tasks shape all land in applyPatch — a status the patch does not
// carry leaves the task as it was (Timeline's `done: [completed, total]` pair
// reads like landedStatus in the guard).
const applyPatch = (id, patch, seq) => {
  const isNew = !state.has(id)
  if (isNew) {
    taskOrder.push(id)
    state.set(id, 'pending')
    intervals.set(id, [])
    if (patch.status === 'done') {
      violations.push({ v: 'V3', seq, ids: [id], detail: 'created as done' })
    }
  }
  const prev = state.get(id)
  let status = patch.status
  if (status === undefined && Array.isArray(patch.done)) {
    const [completed, total] = patch.done
    status = completed >= total ? 'done' : completed > 0 ? 'active' : undefined
  }
  if (status === 'active') {
    const actives = [...state.entries()].filter(([k, v]) => v === 'active' && k !== id && !related(k, id))
    if (actives.length > 0) {
      violations.push({ v: 'V4', seq, ids: [id, ...actives.map(([k]) => k)], detail: `active while ${actives.map(([k]) => k).join(',')} active, no paused` })
    }
    if (prev !== 'paused') intervals.get(id)?.push({ start: seq, end: null })
  }
  if (status === 'paused') {
    const open = intervals.get(id)?.at(-1)
    if (open && open.end === null) open.end = seq
  }
  if (status === 'done') {
    // A group (any task that parents others) is never started directly; its
    // progress derives from its children, so finishing it after the children
    // is the normal shape, not an unstarted-done (the guard agrees: Timeline
    // derives the parent's status, so R2 never sees it as pending).
    if (prev === 'pending' && ![...parentOf.values()].includes(id)) violations.push({ v: 'V2', seq, ids: [id], detail: 'pending -> done (never active)' })
    const open = intervals.get(id)?.at(-1)
    if (open && open.end === null) open.end = seq
    if (patch.note === undefined || patch.note === '') {
      violations.push({ v: 'V5', seq, ids: [id], detail: 'done without note' })
    }
  }
  if (status !== undefined) state.set(id, status)
}

for (const c of calls) {
  const args = c.args ?? {}
  if (Array.isArray(args.patches)) {
    // task_tasks: creations carry no id; the host assigned t-N in order.
    let n = taskOrder.length
    for (const p of args.patches) {
      if (p.id === undefined) {
        n += 1
        applyPatch(`t-${n}`, p, c.seq)
      } else {
        applyPatch(p.id, p, c.seq)
      }
    }
    const doneInCall = args.patches.filter((p) => p.status === 'done')
    if (doneInCall.length > 1) {
      violations.push({ v: 'V1', seq: c.seq, ids: doneInCall.map((p) => p.id), detail: `${doneInCall.length} tasks done in one call` })
    }
  } else if (Array.isArray(args.tasks)) {
    // timeline tree shape: nested { id, status?, done?, children? }.
    const flatDone = []
    const walk = (nodes, parent) => {
      for (const nd of nodes) {
        if (nd?.id) {
          // The timeline tree shape is flat with a `parent` field (or nested
          // `children`); both carry the link the V2/V4 exemptions need.
          if (nd.parent) parentOf.set(nd.id, nd.parent)
          else if (parent) parentOf.set(nd.id, parent)
          applyPatch(nd.id, nd, c.seq)
          if (nd.status === 'done') flatDone.push(nd.id)
        }
        if (Array.isArray(nd?.children)) walk(nd.children, nd?.id)
      }
    }
    walk(args.tasks)
    if (flatDone.length > 1) {
      violations.push({ v: 'V1', seq: c.seq, ids: flatDone, detail: `${flatDone.length} tasks done in one call` })
    }
  } else if (args.id !== undefined && (args.status !== undefined || args.done !== undefined)) {
    // timeline_tasks single-task shape: { id, status?, note?, subtree? }.
    applyPatch(args.id, args, c.seq)
  }
}

// ---- intervals from taskline's own records (fact source) ----
const recordIntervals = new Map()
for (const ev of tlEvents) {
  const id = ev.data?.id ?? ev.data?.task?.id
  if (ev.op === 'create') {
    if (!recordIntervals.has(id)) recordIntervals.set(id, [])
    // A reopen (second create) opens another interval.
    recordIntervals.get(id).push({ start: ev.data?.start?.atSeq ?? ev.data?.task?.start?.atSeq, end: null })
  }
  if (ev.op === 'close') {
    const arr = recordIntervals.get(id) ?? []
    const open = arr.length ? arr[arr.length - 1] : null
    if (open && open.end === null) {
      open.end = ev.data?.end?.atSeq
      open.status = ev.data?.status
    } else {
      arr.push({ start: ev.data?.start?.atSeq, end: ev.data?.end?.atSeq, status: ev.data?.status })
    }
    recordIntervals.set(id, arr)
  }
}

const overlaps = []
// Timeline mode writes no taskline create/close records, so the state
  // machine's intervals are the fact source there; the taskline records win
  // where both exist (0.2-style sessions).
  const source = [...recordIntervals.entries()].some(([, arr]) => arr.length) ? recordIntervals : intervals
  const live = [...source.entries()].filter(([, arr]) => arr.length)
for (let i = 0; i < live.length; i++) {
  for (let j = i + 1; j < live.length; j++) {
    const [a, ia] = live[i]
    const [b, ib] = live[j]
    for (const sa of ia) {
      for (const sb of ib) {
        if (sa.start < sb.start && sb.start < sa.end && sa.end < sb.end) {
          overlaps.push({ a, b, detail: `${a}[${sa.start},${sa.end}] crosses ${b}[${sb.start},${sb.end}]` })
        }
      }
    }
  }
}

const result = {
  calls: calls.map((c) => ({ seq: c.seq, tool: c.tool, brief: briefOf(c) })),
  violations,
  intervals: [...intervals.entries()].map(([id, arr]) => ({ id, arr })),
  recordIntervals: [...recordIntervals.entries()].map(([id, arr]) => ({ id, arr })),
  overlaps,
}
console.log(JSON.stringify(result, null, 2))

function briefOf(c) {
  const a = c.args ?? {}
  if (Array.isArray(a.patches)) {
    return a.patches.map((p) => p.id ? `${p.id}:${p.status ?? 'note'}` : `new:${p.status ?? 'pending'}"${String(p.title ?? '').slice(0, 18)}"`).join(' | ')
  }
  if (a.id !== undefined) return `${a.id}:${a.status ?? '?'}`
  if (Array.isArray(a.tasks)) return 'tree:' + a.tasks.map((t) => t.id ?? t.title).join(',')
  return Object.keys(a).join(',')
}
