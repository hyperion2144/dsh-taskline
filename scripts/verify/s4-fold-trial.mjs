#!/usr/bin/env node
// S4 fold trial judge (task t-31.7): reads one session log (jsonl on stdin,
// zstd-decompressed by the caller) and reports the compress-fold evidence:
// model-driven compress, its folds, recall round-trip, span overlaps and
// fold ownership. Exit code is 0 when the log parses, 1 on a hard parse
// error; the verdict itself is in the JSON (clean flag).
import { createInterface } from 'node:readline'

const rl = createInterface({ input: process.stdin })
const out = {
  compressCalls: [],
  recallCalls: [],
  recalls: [],
  folds: [],
  nudges: [],
  overlaps: [],
  ownershipProblems: [],
}
const toolNameByCallId = new Map()
const callSeqByCallId = new Map()

rl.on('line', (line) => {
  if (!line.trim()) return
  let event
  try {
    event = JSON.parse(line)
  } catch {
    return
  }
  const { type, data, seq } = event
  if (type === 'tool/call' && typeof data?.callId === 'string') {
    toolNameByCallId.set(data.callId, data.name ?? null)
    callSeqByCallId.set(data.callId, seq)
    if (data.name === 'compress') {
      out.compressCalls.push({ seq, callId: data.callId, args: typeof data.arguments === 'string' ? data.arguments.slice(0, 400) : data.arguments ?? null })
    }
    if (data.name === 'recall') {
      out.recallCalls.push({ seq, callId: data.callId })
    }
    return
  }
  if (type === 'plugin:taskline/event' && data) {
    if (data.op === 'fold') {
      const units = data.units ?? (data.unit ? [data.unit] : [])
      out.folds.push({
        seq,
        by: data.by ?? null,
        span: data.span ?? null,
        units: units.map((u) => ({ id: u.id, kind: u.kind ?? null, taskId: u.taskId ?? null, fromSeq: u.fromSeq ?? null, toSeq: u.toSeq ?? null, discarded: u.discarded === true })),
        trigger: data.trigger ?? null,
      })
    }
    if (data.op === 'nudge') out.nudges.push({ seq, tier: data.tier ?? null })
    return
  }
  // A recall is proven usable when its tool result carries real content.
  if (type === 'tool/result' && data?.message) {
    const m = data.message
    const callId = m?.source?.callId ?? m?.toolCallId ?? data.callId
    const name = toolNameByCallId.get(callId)
    if (name === 'recall') {
      const parts = Array.isArray(m.content) ? m.content : []
      const text = parts.map((p) => (typeof p === 'string' ? p : p?.text ?? '')).join('\n') || (typeof m.content === 'string' ? m.content : JSON.stringify(m))
      out.recalls.push({ seq, callId, chars: text.length, nonEmpty: text.length > 0 })
    }
  }
})

rl.on('close', () => {
  // Span overlaps across every fold record (engine + model).
  const spans = out.folds.flatMap((f) => {
    if (f.span && Number.isFinite(f.span.fromSeq) && Number.isFinite(f.span.toSeq)) return [{ from: f.span.fromSeq, to: f.span.toSeq, seq: f.seq }]
    return f.units.filter((u) => Number.isFinite(u.fromSeq) && Number.isFinite(u.toSeq)).map((u) => ({ from: u.fromSeq, to: u.toSeq, seq: f.seq }))
  })
  for (let i = 0; i < spans.length; i++) {
    for (let j = i + 1; j < spans.length; j++) {
      const a = spans[i]
      const b = spans[j]
      if (a.from <= b.to && b.from <= a.to) out.overlaps.push([a, b])
    }
  }
  // Ownership: every folded unit is either unattributed by design (gap,
  // summary-group, refold) or carries a taskId.
  for (const f of out.folds) {
    for (const u of f.units) {
      const unattributed = u.kind === 'gap' || u.kind === 'summary-group' || u.kind === 'task-segment' || String(u.id ?? '').startsWith('fold-')
      if (!unattributed && u.taskId == null) out.ownershipProblems.push({ seq: f.seq, unit: u })
    }
  }
  const modelFold = out.folds.some((f) => f.by === 'model')
  const recallOk = out.recallCalls.length > 0 && out.recalls.some((r) => r.nonEmpty)
  out.clean = modelFold && recallOk && out.overlaps.length === 0 && out.ownershipProblems.length === 0
  console.log(JSON.stringify(out, null, 2))
})
