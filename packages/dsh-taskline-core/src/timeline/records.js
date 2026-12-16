/**
 * Reading Timeline's records off the session log.
 *
 * Timeline writes five record kinds (packages/experimental/timeline/src/records.ts):
 * a full tree snapshot on every update (`plugin:timeline/tree`, also `import`),
 * which tree is current (`select`), that an import finished (`import-ready`),
 * and that a tree left the plan (`remove`). Every tree snapshot carries the
 * `callId` of the tool call that produced it; that call's `tool/result` event
 * is the surface position the update happened at, so the adapter can anchor
 * segments without Timeline recording positions itself.
 */
import { recordReaderOf } from '../records.js'


// The five kinds that move task data. Reports, annotations, replies and
// priorities never change where a task's content sits, so they are not read.
export const TIMELINE_TREE_TYPES = new Set([
  'plugin:timeline/tree',
  'plugin:timeline/import',
  'plugin:timeline/select',
  'plugin:timeline/import-ready',
  'plugin:timeline/remove',
])

const callSeqs = new WeakMap()
const recordsCache = new WeakMap()

/**
 * One scan over the log, cached per session revision: the five Timeline
 * record kinds with their anchors, plus the callId -> seq indexes every
 * derivation needs. `seq` on a record is the log seq the record itself was
 * written at (the "observed at" time); `anchorSeq` is the surface position
 * the update happened at — the tool result of the call, falling back to the
 * call itself, then to the first surface node after it.
 */
export function timelineLogOf(session) {
  if (session === undefined || session === null) return { records: [], calls: new Map(), results: new Map() }
  const seq = session.seq
  const cached = recordsCache.get(session)
  if (cached !== undefined && cached.seq === seq) return cached
  const readRecord = recordReaderOf(session)
  const records = []
  const calls = new Map()
  const results = new Map()
  for (const event of session?.snapshotEvents?.() ?? []) {
    if (typeof event?.seq !== 'number') continue
    if (event.type === 'tool/call') {
      const callId = event.data?.callId
      if (typeof callId === 'string' && !calls.has(callId)) calls.set(callId, event.seq)
      continue
    }
    if (event.type === 'tool/result') {
      const source = event.data?.message?.source
      const callId = source?.callId ?? event.data?.message?.toolCallId
      if (typeof callId === 'string' && !results.has(callId)) results.set(callId, event.seq)
      continue
    }
    const record = readRecord(event)
    if (record === undefined || !TIMELINE_TREE_TYPES.has(record.type)) continue
    records.push({ seq: event.seq, type: record.type, data: record.data })
  }
  // Anchors resolve after the scan. Timeline commits a snapshot per model
  // request as well as per tool call, so most records have no tool/call to
  // anchor to; the record's own position on the log then anchors to the
  // nearest surface node at or after it.
  for (const record of records) {
    const callId = typeof record.data?.callId === 'string' ? record.data.callId : undefined
    const callSeq = callId === undefined ? undefined : calls.get(callId)
    const resultSeq = callId === undefined ? undefined : results.get(callId)
    record.anchorSeq = resultSeq ?? callSeq ?? surfaceSeqFrom(session, record.seq)
    record.anchorSeq = record.anchorSeq === -1 ? undefined : record.anchorSeq
  }
  const built = { seq, records, calls, results }
  recordsCache.set(session, built)
  return built
}

/**
 * The first surface node at or after `seq`: an anchor the attribution can
 * place even when the call itself never became a node. -1 when nothing on
 * the surface is at or past it.
 */
export function surfaceSeqFrom(session, seq) {
  const nodes = session?.surface?.nodes
  if (!Array.isArray(nodes) || typeof seq !== 'number') return -1
  for (const node of nodes) if (node >= seq) return node
  return -1
}
