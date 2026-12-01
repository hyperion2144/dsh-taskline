/**
 * The surface decides what is in force, not the log.
 *
 * A taskline event belongs to the turn that produced it: the nearest surface
 * node at or before it in the log. That turn is in force while its node is on
 * the surface — as logged, rewritten in place (a pruned tool result), or
 * represented by a taskline fold summary. Any other way of disappearing
 * (another plugin's rewind, a truncation, a fork) means the turn was undone;
 * the task state it produced is void until the rewind is reverted. Nothing is
 * deleted: the events stay in the log and come back when their turn does.
 *
 * The surface model mirrors the host's own fold (core/session surface.ts):
 * surface-eligible events append a node, or replace a node range with
 * themselves; `sourceEventSeqs` names every node a replacement shadowed.
 */

const SURFACE_EVENT_TYPES = new Set(['system/message', 'developer/message', 'user/message', 'assistant/message', 'tool/result'])

/** An empty surface model: JSON-safe, so the session projection can persist it. */
export function emptySurface() {
  return { nodes: [], order: [], history: [], shadow: {}, meta: {} }
}

/**
 * Fold one session event into the surface model (in place).
 * @returns the same model, or null when the event does not touch the surface
 *          or names a range the host would have refused.
 */
export function applySurfaceEvent(surface, event) {
  if (event === null || event === undefined || typeof event.seq !== 'number') return null
  if (!SURFACE_EVENT_TYPES.has(event.type) || event.surfaceOp === undefined) return null
  const op = event.surfaceOp
  if (op === 'append') {
    surface.nodes.push(event.seq)
    surface.history.push(event.seq)
  } else if (op !== null && typeof op === 'object' && op.op === 'replace') {
    const start = surface.nodes.indexOf(op.startSeq)
    const end = surface.nodes.indexOf(op.endSeq)
    if (start === -1 || end === -1 || start > end) return null
    surface.nodes.splice(start, end - start + 1, event.seq)
    // The replacement takes the place of the range's first node; the nodes it
    // shadowed keep their order behind it. Seq numbers do not ascend along the
    // surface (a model switch inserts a fresh system row mid-history), so a range
    // is read back by position in this history, never by comparing seqs.
    surface.history.splice(surface.history.indexOf(op.startSeq), 0, event.seq)
  } else return null
  surface.order.push(event.seq)
  const source = eventMessageSource(event)
  const sources = Array.isArray(event.sourceEventSeqs) ? event.sourceEventSeqs : []
  for (const seq of sources) surface.shadow[seq] = event.seq
  surface.meta[event.seq] = {
    type: event.type,
    ...(source === undefined ? {} : { sourceKind: source.kind }),
    ...(source === undefined ? {} : { compactionId: source.compactionId }),
    shadowed: sources.length,
  }
  return surface
}

function eventMessageSource(event) {
  const data = event.data
  if (data === null || typeof data !== 'object') return undefined
  const message = data.message !== undefined && data.message !== null ? data.message : data
  const source = message.source
  if (source === null || typeof source !== 'object') return undefined
  return {
    ...(typeof source.kind === 'string' ? { kind: source.kind } : {}),
    ...(typeof source.compactionId === 'string' ? { compactionId: source.compactionId } : {}),
  }
}

/** Build the surface model of a whole log. */
export function surfaceOf(events) {
  const surface = emptySurface()
  for (const event of events) applySurfaceEvent(surface, event)
  return surface
}

/**
 * Every node that ever reached the surface, in surface order: what the two ends
 * of a range (a unit, a fold's replaced span) mean when they are read back.
 * Null when the log carries a surface operation this model cannot replay.
 */
export function surfaceHistory(events) {
  const surface = emptySurface()
  for (const event of events) {
    const touches = event !== null && typeof event === 'object' && typeof event.seq === 'number'
      && SURFACE_EVENT_TYPES.has(event.type) && event.surfaceOp !== undefined
    if (touches && applySurfaceEvent(surface, event) === null) return null
  }
  return surface.history
}

/** The nearest surface node at or before a log seq: the turn an event belongs to. */
export function anchorOf(surface, seq) {
  for (let index = surface.order.length - 1; index >= 0; index -= 1) {
    if (surface.order[index] <= seq) return surface.order[index]
  }
  return undefined
}

/**
 * Is the turn behind a surface node still in force?
 * @param ledger compaction ids of the folds that stand; null while the ledger
 *        is being built (then any checkpoint counts as standing)
 * @returns 'live' (the node is there, as logged or rewritten in place),
 *          'represented' (a taskline fold summary stands in for it), or
 *          'void' (gone some other way: the turn was undone)
 */
export function turnStatus(surface, anchorSeq, ledger) {
  if (anchorSeq === undefined) return 'live'
  let current = anchorSeq
  const seen = new Set()
  for (;;) {
    if (surface.nodes.includes(current)) return current === anchorSeq ? 'live' : verdict(surface.meta[current], ledger)
    const next = surface.shadow[current]
    if (next === undefined || seen.has(next)) return 'void'
    seen.add(next)
    // Content lives on through a replacement only when that replacement is a
    // standing taskline summary or an in-place rewrite. Anything else — a rewind
    // marker, another plugin's placeholder — ends the turn right there, even if
    // the marker itself is folded away afterwards: a checkpoint stands for the
    // nodes it replaced, not for what the marker had already undone.
    if (passes(surface.meta[next], ledger) === false) return 'void'
    current = next
  }
}

/** Whether a replacement that is itself gone may be walked through. */
function passes(meta, ledger) {
  if (meta === undefined) return false
  if (meta.sourceKind === 'compact-checkpoint') return ledger === null || ledger.has(meta.compactionId)
  return inPlace(meta)
}


/** The verdict of the replacement the chain ends on, which is on the surface. */
function verdict(meta, ledger) {
  if (meta === undefined) return 'void'
  if (meta.sourceKind === 'compact-checkpoint') return ledger === null || ledger.has(meta.compactionId) ? 'represented' : 'void'
  return inPlace(meta) ? 'live' : 'void'
}
/** One message swapped for one message of its own kind: the host allows this only for a pruned tool result and the system head. */
function inPlace(meta) {
  return meta.shadowed === 1 && (meta.type === 'tool/result' || meta.type === 'system/message')
}


/**
 * Whether a rewind undid the turn behind a node. Taskline records are durable
 * metadata: a compaction — DSH 0.3 runs its own again — carries the turn
 * forward whoever produced the checkpoint, while a rewind (`dsh-rewind`)
 * really removes it. `turnStatus` answers the narrower "can the model still
 * see this content"; this answers "did the turn happen at all".
 */
export function undoneByRewind(surface, anchorSeq) {
  if (anchorSeq === undefined) return false
  let current = anchorSeq
  const seen = new Set()
  for (; ;) {
    if (surface.nodes.includes(current)) return false
    const next = surface.shadow[current]
    if (next === undefined || seen.has(next)) return true
    seen.add(next)
    const meta = surface.meta[next]
    // A checkpoint or an in-place rewrite carries the content onward.
    if (meta?.sourceKind === 'compact-checkpoint' || inPlace(meta)) { current = next; continue }
    return true
  }
}
function foldLedger(events, surface) {
  const ledger = new Set()
  for (const event of events) {
    if (event.op !== 'fold' || typeof event.compactionId !== 'string') continue
    if (turnStatus(surface, anchorOf(surface, event.seq ?? 0), null) !== 'void') ledger.add(event.compactionId)
  }
  return ledger
}

/**
 * Split the taskline events by whether their turn is still in force.
 * @returns { effective, undoneFolds } — `undoneFolds` are fold records whose
 *          summary the model can no longer see (the fold itself, or the
 *          checkpoint standing for it, was undone or removed).
 */
export function judgeEvents(events, surface) {
  const ledger = foldLedger(events, surface)
  const effective = []
  const undoneFolds = []
  for (const event of events) {
    if (turnStatus(surface, anchorOf(surface, event.seq ?? 0), ledger) === 'void') {
      if (event.op === 'fold') undoneFolds.push(event)
      continue
    }
    effective.push(event)
  }
  return { effective, undoneFolds }
}

/**
 * The task records whose turn still happened. A compaction carries a turn
 * forward — DSH 0.3 compacts on its own again, and those checkpoints are nobody's
 * fold record — while a rewind removes it. Reading records through the narrower
 * `turnStatus` erased every task from folded history (the tool listed 36, the
 * panel and dock kept only the newest).
 */
export function judgeRecords(events, surface) {
  return events.filter((event) => !undoneByRewind(surface, anchorOf(surface, event.seq ?? 0)))
}
