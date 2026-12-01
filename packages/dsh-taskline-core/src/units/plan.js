/**
 * Plan the foldable units of a session.
 *
 * Pure: everything about the session arrives as arrays and lookups. The output
 * is what the engine and the `compress` tool both reason over — the same list
 * the model sees in a nudge.
 */
import { messageText } from '../attribution/anchors.js'
import { protectedWindow } from './protect.js'
import { DEFAULTS } from '../settings/schema.js'

/** A span below this cannot be folded: its framed summary would not be smaller. */
export const MIN_UNIT_TOKENS = 200
/** Default never-preserve set for the recent zone, when settings omit it (bili's kernel default list). */
export const EXEMPT_TOOLS = Object.freeze(new Set(['read', 'bash']))
export const TOOL_RESULT_MIN_CHARS = 1500
/** Below this a folded result's summary saves nothing; leave it on the surface. */
export const TOOL_RESULT_MIN_TOKENS = 4000
/** A framed LLM summary costs roughly this much; below it a fold saves nothing. */
export const ENGINE_MIN_FOLD_TOKENS = 1200

function sum(tokens, from, to) {
  let total = 0
  for (let index = from; index <= to; index += 1) total += tokens[index] ?? 0
  return total
}

function isClosed(task) {
  return task.status === 'done' || task.status === 'retired'
}

/** An assistant message or a tool result: where a turn's head ends and its work begins. */
function isReply(seq, eventOf) {
  const type = eventOf(seq)?.type
  return type === 'assistant/message' || type === 'tool/result'
}
/**
 * A row the harness regenerates at the next step once it leaves the surface:
 * the system rows and the context contributors' rows (agent instructions, runtime
 * context, skill catalog) — thousands of tokens each. Folding one saves
 * nothing: it is back before the next request, and the tail was re-billed.
 */
function isRegeneratedRow(event) {
  if (event?.type === 'system/message' || event?.type === 'developer/message') return true
  if (event?.type !== 'user/message') return false
  const kind = event.data?.source?.kind
  return kind === 'agent-instructions' || kind === 'runtime-context' || kind === 'skill-catalog'
}

/**
 * @param input.tree folded tree
 * @param input.nodes surface seqs
 * @param input.tokensOf(seq) token count of one surface node
 * @param input.eventOf(seq) event behind a surface node
 * @param input.positionOf(seq) surface position of a seq (relocating through checkpoints)
 * @param input.turns turn number per position
 * @param input.openTurn open turn number or null
 * @param input.toolNameAt(position) tool name behind a tool/result position
 * @param input.compress resolved compress settings (protection, exemptions)
 * @param input.gapSplits divided runs of unattributed conversation (tree.gapSplits)
 * @param input.contextWindow model context window (scales the open-task protection limit)
 * @param input.isBalancedBefore(position) tool-pair balance check for chunk cuts
 * @param input.isBalancedAfter(seq) tool-pair balance check for unit ends
 * @param input.limits protected-window overrides (tests)
 * @returns { protectedFrom, level, units, refoldGroups, checkpoints, tokens, taskAt, heads, excerptAt } —
 *   the last four for the forced fold (units/retain.js)
 */
export function planUnits(input) {
  const { tree, nodes, tokensOf, eventOf, positionOf, turns, openTurn, toolNameAt, isBalancedBefore, isBalancedAfter, charsOf } = input
  const gapSplits = Array.isArray(input.gapSplits) ? input.gapSplits : []
  const compress = { ...DEFAULTS.compress, ...(input.compress ?? {}) }
  const n = nodes.length
  const excerptOf = excerptOfFactory(nodes)
  const tokens = nodes.map((seq) => Number(tokensOf(seq)) || 0)
  /**
   * The summary title line of a checkpoint event (its first `## <unitId>`
   * heading), or '' when the event is not a checkpoint or has none. This is what
   * lets a step list and a distill nudge name a checkpoint without an excerpt
   * (review #109 — checkpoint rows read as empty otherwise).
   */
  function checkpointHeading(event) {
    if (event?.type !== 'user/message' || event.data?.source?.kind !== 'compact-checkpoint') return ''
    const content = event.data?.content
    const text = typeof content === 'string' ? content : Array.isArray(content) ? content.map((block) => (block?.type === 'text' ? String(block.text ?? '') : '')).join('\n') : ''
    return /^##\s+.*$/m.exec(text)?.[0]?.trim() ?? ''
  }

  // Tier of each checkpoint (fold/unit.js stamps it in the checkpoint's source):
  // the distillation masses and the count triggers read it (decide.js).
  const checkpointTier = nodes.map((seq) => {
    const event = eventOf(seq)
    return event?.type === 'user/message' && event.data?.source?.kind === 'compact-checkpoint'
      ? Math.min(3, Math.max(1, Number(event.data?.source?.tier) || 1))
      : null
  })
  const isCheckpoint = checkpointTier.map((tier) => tier !== null)
  const isSystemHead = nodes.map((seq) => {
    const type = eventOf(seq)?.type
    return type === 'system/message' || type === 'developer/message'
  })
  // A row taskline itself appended (a nudge, a snapshot, a control request): a
  // few hundred tokens of instruction, spent once handled. It never ends a run
  // of checkpoints — the group folds through it — or a nudge that landed
  // between two checkpoints would keep them from ever re-folding together
  // (headless r36: the turn-opening nudge sits between the first two).
  const isTasklineRow = nodes.map((seq) => eventOf(seq)?.data?.source?.kind === 'taskline')
  // What a gap holds of its own: a gap is conversation no task covers, and
  // taskline's rows are not conversation. They count for the fold's size, not
  // for whether the gap is a unit — a nudge between two checkpoints must not
  // become a unit that keeps the checkpoints from re-folding as one group.
  // A real conversation message: what billion-context's recent zone counts.
  // Checkpoints, system heads, taskline rows and the rows the harness
  // regenerates are bookkeeping, not messages.
  const isMessage = nodes.map((seq) => {
    const event = eventOf(seq)
    const type = event?.type
    if (type !== 'user/message' && type !== 'assistant/message' && type !== 'tool/result') return false
    return type !== 'user/message' || event.data?.source?.kind === 'user'
  })
  // Content that never folds, wherever it sits: a protected tool's result, the
  // latest instance of a `protectedLatestTools` tool, a user message matching a
  // `protectedUserPatterns` literal, and the session's first real user message
  // (bili keeps the opening request visible; the last one sits in the recent zone).
  const protectedTools = new Set((compress.protectedTools ?? []).map(String))
  const latestTools = new Set((compress.protectedLatestTools ?? []).map(String))
  const latestInstanceOf = new Map()
  if (latestTools.size > 0) {
    for (let index = 0; index < n; index += 1) {
      const name = toolNameAt?.(index) ?? null
      if (name !== null && latestTools.has(name)) latestInstanceOf.set(name, index)
    }
  }
  const patterns = (compress.protectedUserPatterns ?? []).map((pattern) => String(pattern).toLowerCase()).filter((pattern) => pattern.length > 0)
  const neverFolds = nodes.map((seq, index) => {
    const event = eventOf(seq)
    if (event?.type === 'tool/result') {
      const name = toolNameAt?.(index) ?? null
      return name !== null && (protectedTools.has(name) || (latestTools.has(name) && latestInstanceOf.get(name) === index))
    }
    if (event?.type === 'user/message' && event.data?.source?.kind === 'user' && patterns.length > 0) {
      const text = messageText(event).toLowerCase()
      return patterns.some((pattern) => text.includes(pattern))
    }
    return false
  })
  let firstUser = -1
  for (let index = 0; index < n; index += 1) {
    const event = eventOf(nodes[index])
    if (event?.type === 'user/message' && event.data?.source?.kind === 'user') { firstUser = index; break }
  }
  const isBarrier = nodes.map((_, index) => neverFolds[index] || index === firstUser)
  // The recent zone's exempt tools: results that count as engine exhaust, not
  // messages (bili's neverPreserveRecentTools) — and fold inside the zone.
  const exemptTools = compress.neverPreserveRecentTools === undefined
    ? EXEMPT_TOOLS
    : new Set((compress.neverPreserveRecentTools ?? []).map(String))
  const ownTokens = tokens.map((value, index) => (isTasklineRow[index] ? 0 : value))
  const isRegenerated = nodes.map((seq) => isRegeneratedRow(eventOf(seq)))
  // The head of the latest turn — its system rows, the request that opened it
  // and the rows the harness injects for it — never folds by force: the
  // harness regenerates those rows as soon as the newest copy leaves the
  // surface, so replacing them saves nothing and costs the tail a re-bill.
  // Older copies, from turns that are over, are ordinary history.
  let headGroupFrom = 0
  // Rows without a turn (checkpoints, rows the harness injects) sit on either
  // side of the boundary; the walk stops at the first row of an earlier turn.
  const latestTurn = [...turns].reverse().find((turn) => turn !== undefined && turn !== null) ?? null
  for (let index = n - 1; index > 0; index -= 1) {
    const turn = turns[index]
    if (turn === undefined || turn === null || turn === latestTurn) continue
    headGroupFrom = index + 1
    break
  }
  while (headGroupFrom > 0 && isSystemHead[headGroupFrom - 1]) headGroupFrom -= 1
  let headGroupTo = headGroupFrom - 1
  while (headGroupTo + 1 < n && !isReply(nodes[headGroupTo + 1], eventOf)) headGroupTo += 1

  // Task spans as positions.
  const taskSpans = []
  for (const id of tree.order) {
    const task = tree.tasks.get(id)
    // A planned task owns nothing until it is started; one closed while still
    // planned never started, so it never owns anything either.
    if (task.status === 'pending' || task.neverStarted === true) continue
    // A task owns one span per segment: create/reopen opens one, close ends it.
    // A reopened task keeps the attribution of its earlier, closed segments.
    const segments = Array.isArray(task.segments) ? task.segments : [{ start: task.start, end: task.end }]
    for (const segment of segments) {
      const start = positionOf(segment.start.anchorSeq, 'start')
      if (start < 0 || start >= n) continue
      // A start anchor a checkpoint stands for: the task's beginning is already
      // folded away, and what remains of it must be named after where it starts.
      const relocated = positionOf(segment.start.anchorSeq) !== start
      let end = segment.end === undefined ? n - 1 : positionOf(segment.end.anchorSeq)
      // A segment whose whole range is already folded away relocates to nothing.
      if (end < start) continue
      end = Math.max(start, Math.min(end, n - 1))
      // A task closed by a tool call ends on the assistant message that holds the
      // call; its result nodes belong to the task too, or the pair could never fold.
      if (segment.end !== undefined && isBalancedAfter !== undefined) {
        while (end + 1 < n && !isBalancedAfter(nodes[end])) end += 1
      }
      taskSpans.push({ task, start, end, depth: id.split('.').length - 1, closed: segment.end !== undefined, relocated })
    }
  }
  // Innermost covering task per position (children win over parents).
  const covered = new Array(n).fill(null)
  for (const span of [...taskSpans].sort((left, right) => right.depth - left.depth)) {
    for (let index = span.start; index <= span.end; index += 1) {
      if (covered[index] === null) covered[index] = span.task.id
    }
  }

  // billion-context's recent zone: the last `preserveRecentMessages` conversation
  // messages and every message within the last `preserveRecentTokens` tokens,
  // whichever keeps more — walk back until both minimums are met. A tool result
  // whose tool is in `neverPreserveRecentTools` is engine exhaust: it counts as
  // neither a message nor mass (and folds inside the zone, exempt).
  const zoneMessage = (index) => {
    if (!isMessage[index]) return false
    if (eventOf(nodes[index])?.type !== 'tool/result') return true
    const name = toolNameAt?.(index) ?? null
    return !(name !== null && exemptTools.has(name))
  }
  // Each knob that is set pulls the zone back; the zone is the wider of the two
  // (bili's rule: the last N messages OR the last T tokens, whichever keeps more).
  // Both zero: no recent zone at all.
  const wantMessages = compress.preserveRecentMessages > 0
  const wantTokens = compress.preserveRecentTokens > 0
  let recentFrom = 0
  if (wantMessages || wantTokens) {
    let counted = 0
    let zoneTokens = 0
    for (let index = n - 1; index >= 0; index -= 1) {
      if (zoneMessage(index)) {
        counted += 1
        zoneTokens += tokens[index] ?? 0
      }
      recentFrom = index
      if ((wantMessages && counted >= compress.preserveRecentMessages) || (wantTokens && zoneTokens >= compress.preserveRecentTokens)) break
    }
  } else {
    recentFrom = n
  }
  const { protectedFrom, level } = protectedWindow({
    length: n,
    recentFrom,
    contextWindow: input.contextWindow,
    limits: input.limits,
  })
  const candidates = []
  for (const span of taskSpans) {
    // Only ended segments fold. The last segment of a closed task is the task
    // unit itself; an earlier segment of a reopened task is a task-segment.
    if (!span.closed || span.end < span.start) continue
    const lastSegment = span.task.end !== undefined && span.task.end.anchorSeq === span.task.segments?.at(-1)?.end?.anchorSeq && span.start === positionOf(span.task.start.anchorSeq, 'start')
    const wholeTask = isClosed(span.task) && lastSegment
    const children = taskSpans.filter((other) => other.task.parentTaskId === span.task.id && other.start >= span.start && other.end <= span.end).sort((left, right) => left.start - right.start)
    if (children.length === 0) {
      candidates.push({ kind: wholeTask ? 'task' : 'task-segment', taskId: span.task.id, title: span.task.title, from: span.start, to: span.end, relocated: span.relocated })
      continue
    }
    // A closed parent folds only its own residual segments; children are units of their own.
    let cursor = span.start
    for (const child of children) {
      if (child.start > cursor) candidates.push({ kind: 'task-segment', taskId: span.task.id, title: span.task.title, from: cursor, to: child.start - 1, relocated: span.relocated })
      cursor = Math.max(cursor, child.end + 1)
    }
    if (cursor <= span.end) candidates.push({ kind: 'task-segment', taskId: span.task.id, title: span.task.title, from: cursor, to: span.end, relocated: span.relocated })
  }

  // Open tasks: their folded history belongs to them, and the foldable HEAD is
  // the run from the task's start to the last closed tool pair before the
  // protected window, over turns that have ended. The task stays open — only
  // the head is replaced (task-driven compaction, §3). The model picks the
  // boundary by folding the unit the plan offers; it may also split the task first.
  for (const span of taskSpans) {
    if (span.closed || span.end < span.start) continue
    const limit = Math.min(span.end, protectedFrom - 1)
    const children = taskSpans.filter((other) => other.task.parentTaskId === span.task.id && other.start >= span.start && other.end <= span.end).sort((left, right) => left.start - right.start)
    // An open task's own runs exclude its children: a child (open or closed) is a
    // unit of its own, so the parent's head must not span the child's content
    // (nested open tasks listed overlapping units — the parent and the child
    // named the same range). Each residual run offers its foldable head.
    const runs = []
    if (children.length === 0) {
      runs.push([span.start, limit])
    } else {
      let cursor = span.start
      for (const child of children) {
        if (child.start > cursor) runs.push([cursor, Math.min(child.start - 1, limit)])
        cursor = Math.max(cursor, child.end + 1)
      }
      if (cursor <= limit) runs.push([cursor, limit])
    }
    for (const [from, to] of runs) {
      if (from > to) continue
      let head = to
      while (head >= from && ((openTurn !== null && turns[head] === openTurn) || (isBalancedAfter !== undefined && !isBalancedAfter(nodes[head])))) head -= 1
      if (head < from) continue
      candidates.push({ kind: 'task', taskId: span.task.id, title: span.task.title, from, to: head, relocated: span.relocated, head: true })
    }
  }
  // Gaps: message positions no task covers.
  for (let index = 0; index < n;) {
    if (covered[index] !== null || isSystemHead[index]) {
      index += 1
      continue
    }
    let end = index
    while (end + 1 < n && covered[end + 1] === null && !isSystemHead[end + 1]) end += 1
    // A run the model divided (gap-split): each part is a unit of its own, still
    // unattributed — the model drew these boundaries, the engine only reads them.
    const split = gapSplits.find((entry) => nodes[index] <= entry.gapFromSeq && nodes[end] >= entry.gapToSeq)
    if (split !== undefined) {
      const total = split.parts.length
      for (let partIndex = 0; partIndex < total; partIndex += 1) {
        const part = split.parts[partIndex]
        const partFrom = nodes.indexOf(part.fromSeq)
        const partTo = nodes.indexOf(part.toSeq)
        if (partFrom < 0 || partTo < partFrom) continue
        candidates.push({ kind: 'gap', taskId: null, title: `未归属对话 · 第 ${partIndex + 1}/${total} 段`, from: partFrom, to: partTo })
      }
    } else {
      candidates.push({ kind: 'gap', taskId: null, title: excerptOf(index, end, eventOf) ?? '未归属对话', from: index, to: end })
    }
    index = end + 1
  }

  const units = []
  // One measure: the caller's `charsOf` reads the real text. A token-times-four estimate
  // would disagree with the fold record over the same span.
  const unitChars = (fromSeq, toSeq) => (typeof charsOf === 'function' ? Number(charsOf(fromSeq, toSeq)) : Number.NaN)
  for (const candidate of candidates) {
    const from = candidate.from === 0 && isSystemHead[0] ? 1 : candidate.from
    const to = Math.min(candidate.to, protectedFrom - 1)
    if (from > to) continue
    // A closed task is a unit whatever its size: it is what the record and the
    // fold page name (review #54). Only gaps need the minimum: loose nodes are
    // the ones too small to be one.
    const floor = candidate.taskId === null ? MIN_UNIT_TOKENS : 0
    // Folded content, rows the harness regenerates and protected content are
    // left alone: split around checkpoints, around those rows and barriers.
    const pieces = []
    let start = -1
    // Why a piece begins where it does: the surface row in front of it never
    // folds (a checkpoint, a row the harness regenerates, protected content).
    // A task split by such rows is several units, and the nudge says why.
    let pendingReason = null
    for (let index = from; index <= to; index += 1) {
      if (isCheckpoint[index] || isRegenerated[index] || isBarrier[index]) {
        if (start >= 0) {
          pieces.push([start, index - 1, pendingReason])
          start = -1
        }
        pendingReason = isCheckpoint[index] ? 'checkpoint' : isRegenerated[index] ? 'regenerated' : 'protected'
      } else if (start < 0) {
        start = index
      }
    }
    if (start >= 0) pieces.push([start, to, pendingReason])
    // A fragment a split cut off — the request in front of the rows the harness
    // injected for it, a step marker behind a checkpoint — is not the task itself:
    // it needs the gap minimum. A task that is small as a whole still folds.
    const kept = pieces.filter(([pieceFrom, pieceTo]) => pieces.length === 1 || sum(tokens, pieceFrom, pieceTo) >= MIN_UNIT_TOKENS)
    for (const piece of kept) {
      if (sum(candidate.taskId === null ? ownTokens : tokens, piece[0], piece[1]) < floor) continue
      // No chunking: a foldable unit is never cut. It is one task (or one closed
      // segment of a reopened task, or an open task's head), folded whole,
      // whatever its size — the unit is the task (ADR 0021, 2026-12-15).
      let chunkFrom = piece[0]
      let chunkTo = piece[1]
      // A boundary that starts inside a tool pair (the previous task's close
      // result) is moved past the pair; one that ends inside is trimmed back.
      while (chunkFrom < chunkTo && isBalancedBefore !== undefined && !isBalancedBefore(chunkFrom)) chunkFrom += 1
      while (chunkTo > chunkFrom && isBalancedAfter !== undefined && !isBalancedAfter(nodes[chunkTo])) chunkTo -= 1
      // A span that is still unbalanced (a lone close result whose call sits in
      // the previous task's last node) cannot be a unit: it folds later with the
      // gap behind it, once the protected window has moved past it.
      if (isBalancedBefore !== undefined && !isBalancedBefore(chunkFrom)) continue
      if (isBalancedAfter !== undefined && !isBalancedAfter(nodes[chunkTo])) continue
      const size = sum(tokens, chunkFrom, chunkTo)
      if ((candidate.taskId === null ? sum(ownTokens, chunkFrom, chunkTo) : size) < floor) continue
      // A segment that does not start where its task began is the rest of a task
      // that was already folded in part or reopened: its id carries its start seq
      // so it never collides with an earlier record of the same task. An open
      // task's head after its first fold is such a segment too.
      const segmented = kept.length > 1 || candidate.kind === 'task-segment' || candidate.relocated === true || candidate.head === true
      units.push({
        id: candidate.taskId === null ? `gap-${nodes[chunkFrom]}` : `${candidate.taskId}${segmented ? `#${nodes[chunkFrom]}` : ''}`,
        kind: candidate.kind,
        taskId: candidate.taskId,
        title: candidate.title,
        fromSeq: nodes[chunkFrom],
        toSeq: nodes[chunkTo],
        fromPos: chunkFrom,
        toPos: chunkTo,
        tokens: size,
        chars: unitChars(nodes[chunkFrom], nodes[chunkTo]),
        excerpt: excerptOf(chunkFrom, chunkTo, eventOf),
        ...(candidate.head === true ? { head: true } : {}),
        ...(piece[2] === null || piece[2] === undefined ? {} : { splitBy: piece[2] }),
      })
    }
  }

  // Large tool results from exempt tools may fold even inside the protected window.
  // The result node alone is the unit; it is only emitted when it is a balanced
  // region by itself (programmatic tool calls merge the call into the result).
  for (let index = Math.max(protectedFrom, 1); index < n; index += 1) {
    const event = eventOf(nodes[index])
    if (event?.type !== 'tool/result') continue
    const name = toolNameAt?.(index) ?? null
    if (!exemptTools.has(name)) continue
    if (messageText(event).length < TOOL_RESULT_MIN_CHARS) continue
    if (tokens[index] < TOOL_RESULT_MIN_TOKENS) continue
    // A separate call node right before its result folds with it; a merged
    // (programmatic) result is balanced on its own.
    const callId = event.data?.message?.toolCallId
    const previous = index > 0 ? eventOf(nodes[index - 1]) : undefined
    const previousBlocks = (previous?.data?.message ?? previous?.data)?.content
    const paired = previous?.type === 'assistant/message' && typeof callId === 'string' && Array.isArray(previousBlocks)
      && previousBlocks.some((block) => (block?.type === 'tool-call' || block?.type === 'tool_use') && (block.id === callId || block.toolCallId === callId))
    const from = paired ? index - 1 : index
    if (isBalancedBefore !== undefined && !isBalancedBefore(from)) continue
    if (isBalancedAfter !== undefined && !isBalancedAfter(nodes[index])) continue
    units.push({
      id: `tool-${nodes[index]}`,
      kind: 'tool-result',
      taskId: covered[index],
      title: `工具结果：${name}`,
      fromSeq: nodes[from],
      toSeq: nodes[index],
      fromPos: from,
      toPos: index,
      tokens: sum(tokens, from, index),
    })
  }
  units.sort((left, right) => left.fromPos - right.fromPos)

  // One task can surface as several units: the rows in front of a piece
  // (checkpoints, rows the harness regenerates, protected content) never fold
  // with it. Number the segments of each task so the nudge can say "2 of 3"
  // and why the previous one stopped (review #100).
  const byTask = new Map()
  for (const unit of units) {
    // The segment numbering here is for pieces a checkpoint, a regenerated row
    // or protected content cut apart (the engine never carves a task: ADR 0021).
    if (unit.taskId === null) continue
    if (!byTask.has(unit.taskId)) byTask.set(unit.taskId, [])
    byTask.get(unit.taskId).push(unit)
  }
  for (const list of byTask.values()) {
    if (list.length < 2) continue
    for (let index = 0; index < list.length; index += 1) list[index].segment = { index: index + 1, count: list.length }
  }

  // Distill groups: runs of checkpoints with nothing foldable in between. A
  // group is what a tier-2/tier-3 distillation folds — one replacement covering
  // every checkpoint of the run. Whether it pays is the tier thresholds' call
  // (decide.js), not the planner's: no per-group size floor, no count cap.
  const refoldGroups = []
  let run = []
  const flush = () => {
    if (run.length >= 2) {
      const tiers = [...new Set(run.map((index) => checkpointTier[index]).filter(Number.isFinite))].sort()
      const counts = {}
      for (const tier of tiers) counts[tier] = run.filter((index) => checkpointTier[index] === tier).length
      refoldGroups.push({
        id: `fold-${nodes[run[0]]}`,
        kind: 'summary-group',
        taskId: null,
        title: `再折叠（${run.length} 条摘要）`,
        fromSeq: nodes[run[0]],
        toSeq: nodes[run[run.length - 1]],
        fromPos: run[0],
        toPos: run[run.length - 1],
        tokens: sum(tokens, run[0], run[run.length - 1]),
        tiers,
        counts,
        // Each member checkpoint with its own seq and title line, so the distill
        // nudge can name what the merge covers (review #109): a group listed by id
        // alone cannot be matched against checkpoints in the context.
        members: run.map((index) => ({
          seq: nodes[index],
          title: checkpointHeading(eventOf(nodes[index])),
        })),
      })
    }
    run = []
  }
  // A run continues through checkpoints and through leftovers too small to fold
  // on their own (a close result, a create call): those fold with the group.
  // A barrier — a protected message, the first user message — ends the run: it
  // cannot be replaced with the checkpoints around it.
  for (let index = 0; index < n;) {
    if (!isCheckpoint[index]) {
      index += 1
      continue
    }
    run = [index]
    let next = index + 1
    while (next < n) {
      if (isCheckpoint[next]) {
        run.push(next)
        next += 1
        continue
      }
      if (isSystemHead[next] || isBarrier[next] || (!isTasklineRow[next] && tokens[next] >= MIN_UNIT_TOKENS)) break
      next += 1
    }
    flush()
    index = next
  }

  // Checkpoint positions: a checkpoint no unit covers is a prior summary. A run
  // of units never spans one, so nothing is replaced without a summary of its own.
  const checkpoints = []
  for (let index = 0; index < n; index += 1) if (isCheckpoint[index]) checkpoints.push(index)
  // What the forced fold needs beside the units (units/retain.js): the price
  // of every position, the task that covers it, and the system heads, which
  // never fold.
  // What the forced fold needs beside the units (units/retain.js): the price
  // of every position, the task that covers it, and the system heads, which
  // never fold.
  return { protectedFrom, level, units, refoldGroups, checkpoints, tokens, taskAt: covered, heads: isSystemHead, headGroupFrom, headGroupTo, excerptAt: (from, to) => excerptOf(from, to, eventOf) }
}

/**
 * Units the `compress` tool may accept right now, keyed by id, re-fold groups
 * included. A unit also answers to `<id>#<fromSeq>`: a task with several segments
 * names every one of them `t-1#<seq>`, and the one that is left `t-1` once the
 * others have folded — a nudge written before a fold in the same turn still
 * carries the old name (200k benchmark r38: the model folded the newer segment
 * first, and its second call in that turn was rejected as not foldable).
 * @param plan the unit plan
 * @returns Map from id (and alias) to unit
 */
export function unitIndex(plan) {
  const units = [...plan.units, ...(plan.refoldGroups ?? [])]
  const index = new Map(units.map((unit) => [unit.id, unit]))
  for (const unit of units) {
    const alias = `${unit.id}#${unit.fromSeq}`
    if (!index.has(alias)) index.set(alias, unit)
  }
  // A name from an earlier step: chunked ids no longer exist (a unit is never
  // cut, ADR 0021) and a segment may have folded or rejoined its task. The seq
  // in the name still identifies the content, so it resolves to whichever unit
  // holds it now — the model can act on a nudge written before the plan moved.
  const seq = (name) => {
    const found = /#(\d+)$/.exec(String(name ?? ''))
    return found === null ? null : Number(found[1])
  }
  const unitsBySeq = [...units].sort((left, right) => left.fromPos - right.fromPos)
  const resolveBySeq = (wanted, fallback) => {
    if (wanted === null) return undefined
    const holder = unitsBySeq.find((unit) => unit.fromSeq <= wanted && unit.toSeq >= wanted)
    if (holder !== undefined) return holder
    // Rejoined into the task itself: the task unit starts before the name.
    const task = String(fallback).split('#')[0]
    return unitsBySeq.find((unit) => unit.id === task)
  }
  return {
    get(name) {
      const exact = index.get(String(name))
      if (exact !== undefined) return exact
      return resolveBySeq(seq(name), name)
    },
    has(name) {
      return this.get(name) !== undefined
    },
    units,
  }
}

/**
 * The units one fold takes: the most recently consumed ones, newest first,
 * until they hold one step's worth (ADR 0010). A fold whose end sits next to
 * the protected window re-bills only the tail behind it, while folding an
 * older unit with newer ones still unfolded behind it re-bills all of them;
 * so the recommendation starts at the window and walks back. Re-fold groups
 * are units on the surface too and are recommended like any other: a group of
 * old checkpoints joins the step only when nothing foldable is newer than it.
 * @param plan the unit plan
 * @param stepTokens one fold's worth; null takes every unit
 * @returns `{ recommended, rest }`, both in surface order (oldest first)
 */
export function recommendUnits(plan, stepTokens) {
  // Re-fold groups are units on the surface too: newest first, a group of old
  // checkpoints joins the step only when nothing foldable is newer than it.
  const units = [...(plan.units ?? []), ...(plan.refoldGroups ?? [])]
  if (stepTokens === null || stepTokens === undefined) return { recommended: units, rest: [] }
  const picked = []
  let total = 0
  for (const unit of [...units].sort((left, right) => right.toPos - left.toPos || right.fromPos - left.fromPos)) {
    // At least one unit, whatever the step: a nudge with nothing to name folds nothing.
    if (total >= stepTokens && picked.length > 0) break
    picked.push(unit)
    total += unit.tokens ?? 0
  }
  const ids = new Set(picked.map((unit) => unit.id))
  const byPosition = (left, right) => left.fromPos - right.fromPos || left.toPos - right.toPos
  return { recommended: picked.sort(byPosition), rest: units.filter((unit) => !ids.has(unit.id)).sort(byPosition) }
}

/** First human message in a span, else the first model text, as a short excerpt. */
function excerptOfFactory(nodes) {
  return (from, to, eventOf) => {
    const textOf = (event) => {
      const message = event?.data?.message ?? event?.data
      const content = message?.content
      if (typeof content === 'string') return content
      if (!Array.isArray(content)) return ''
      return content.map((block) => (block?.type === 'text' ? String(block.text ?? '') : '')).filter(Boolean).join('\n')
    }
    const clean = (text) => text.replace(/\s+/g, ' ').trim()
    let fallback = ''
    for (let index = from; index <= to; index += 1) {
      const event = eventOf(nodes[index])
      if (event === undefined) continue
      if (event.type === 'user/message' && event.data?.source?.kind === 'user') {
        const text = clean(textOf(event))
        return text === '' ? null : `「${text.slice(0, 80)}」`
      }
      if (fallback === '' && event.type === 'assistant/message') fallback = clean(textOf(event))
    }
    return fallback === '' ? null : `「${fallback.slice(0, 80)}」`
  }
}
