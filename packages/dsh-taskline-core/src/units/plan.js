/**
 * Plan the foldable units of a session.
 *
 * Pure: everything about the session arrives as arrays and lookups. The output
 * is what the engine and the `compress` tool both reason over — the same list
 * the model sees in a nudge.
 */
import { messageText } from '../attribution/anchors.js'
import { chunkSpan } from './chunk.js'
import { protectedWindow } from './protect.js'

/** A span below this cannot be folded: its framed summary would not be smaller. */
export const MIN_UNIT_TOKENS = 200
/** Tool results this large, from these tools, may fold inside the protected window. */
export const EXEMPT_TOOLS = Object.freeze(new Set(['read', 'bash']))
export const TOOL_RESULT_MIN_CHARS = 1500
/** Below this a folded result's summary saves nothing; leave it on the surface. */
export const TOOL_RESULT_MIN_TOKENS = 4000
/** A framed LLM summary costs roughly this much; below it a fold saves nothing. */
export const ENGINE_MIN_FOLD_TOKENS = 1200
/** Re-folding already-summarized checkpoints only pays off for a sizable group. */
export const MIN_REFOLD_GROUP_TOKENS = 2000

function sum(tokens, from, to) {
  let total = 0
  for (let index = from; index <= to; index += 1) total += tokens[index] ?? 0
  return total
}

function isClosed(task) {
  return task.status === 'done' || task.status === 'retired'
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
 * @param input.config.maxChunkTokens / refoldGroupSize
 * @param input.contextWindow model context window (scales the open-task protection limit)
 * @param input.isBalancedBefore(position) tool-pair balance check for chunk cuts
 * @param input.isBalancedAfter(seq) tool-pair balance check for unit ends
 * @param input.limits protected-window overrides (tests)
 * @returns { protectedFrom, level, units, refoldGroups }
 */
export function planUnits(input) {
  const { tree, nodes, tokensOf, eventOf, positionOf, turns, openTurn, toolNameAt, isBalancedBefore, isBalancedAfter } = input
  const config = { maxChunkTokens: 30000, refoldGroupSize: 4, ...input.config }
  const n = nodes.length
  const excerptOf = excerptOfFactory(nodes)
  const tokens = nodes.map((seq) => Number(tokensOf(seq)) || 0)
  const isCheckpoint = nodes.map((seq) => {
    const event = eventOf(seq)
    return event?.type === 'user/message' && event.data?.source?.kind === 'compact-checkpoint'
  })
  const isSystemHead = nodes.map((seq) => {
    const type = eventOf(seq)?.type
    return type === 'system/message' || type === 'developer/message'
  })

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
      let end = segment.end === undefined ? n - 1 : positionOf(segment.end.anchorSeq)
      // A segment whose whole range is already folded away relocates to nothing.
      if (end < start) continue
      end = Math.max(start, Math.min(end, n - 1))
      // A task closed by a tool call ends on the assistant message that holds the
      // call; its result nodes belong to the task too, or the pair could never fold.
      if (segment.end !== undefined && isBalancedAfter !== undefined) {
        while (end + 1 < n && !isBalancedAfter(nodes[end])) end += 1
      }
      taskSpans.push({ task, start, end, depth: id.split('.').length - 1, closed: segment.end !== undefined })
    }
  }
  // Innermost covering task per position (children win over parents).
  const covered = new Array(n).fill(null)
  for (const span of [...taskSpans].sort((left, right) => right.depth - left.depth)) {
    for (let index = span.start; index <= span.end; index += 1) {
      if (covered[index] === null) covered[index] = span.task.id
    }
  }

  const openRoot = tree.openRootId === null ? null : tree.tasks.get(tree.openRootId) ?? null
  const openRootStart = openRoot === null ? -1 : positionOf(openRoot.start.anchorSeq, 'start')
  const rootStart = openRootStart >= 0 && openRootStart < n ? openRootStart : null
  const rootTokens = rootStart === null ? 0 : sum(tokens, rootStart, n - 1)
  const openTurnStart = openTurn === null ? -1 : turns.indexOf(openTurn)
  const turnStart = openTurnStart >= 0 ? openTurnStart : null
  const turnTokens = turnStart === null ? 0 : sum(tokens, turnStart, n - 1)
  const { protectedFrom, level } = protectedWindow({
    length: n,
    openRootStart: rootStart,
    openRootTokens: rootTokens,
    openTurnStart: turnStart,
    openTurnTokens: turnTokens,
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
      candidates.push({ kind: wholeTask ? 'task' : 'task-segment', taskId: span.task.id, title: span.task.title, from: span.start, to: span.end })
      continue
    }
    // A closed parent folds only its own residual segments; children are units of their own.
    let cursor = span.start
    for (const child of children) {
      if (child.start > cursor) candidates.push({ kind: 'task-segment', taskId: span.task.id, title: span.task.title, from: cursor, to: child.start - 1 })
      cursor = Math.max(cursor, child.end + 1)
    }
    if (cursor <= span.end) candidates.push({ kind: 'task-segment', taskId: span.task.id, title: span.task.title, from: cursor, to: span.end })
  }

  // An oversized open root task exposes its closed turns as partial-fold units —
  // only the positions it owns itself: closed children are units of their own,
  // so a run breaks wherever a child task covers the positions.
  if (openRoot !== null && level !== 'task' && rootStart !== null) {
    let run = null
    const flush = () => {
      if (run !== null) candidates.push({ kind: 'task-partial', taskId: openRoot.id, title: openRoot.title, from: run.first, to: run.last })
      run = null
    }
    for (let index = rootStart; index <= n; index += 1) {
      const turn = index < n ? turns[index] : null
      const own = index < n && covered[index] === openRoot.id && turn !== null && turn !== openTurn
      if (!own) {
        flush()
        continue
      }
      if (run !== null && run.turn === turn) run.last = index
      else {
        flush()
        run = { turn, first: index, last: index }
      }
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
    candidates.push({ kind: 'gap', taskId: null, title: excerptOf(index, end, eventOf) ?? '未归属对话', from: index, to: end })
    index = end + 1
  }

  const units = []
  for (const candidate of candidates) {
    const from = candidate.from === 0 && isSystemHead[0] ? 1 : candidate.from
    const to = Math.min(candidate.to, protectedFrom - 1)
    if (from > to) continue
    // Folded content inside the span is left alone: split around checkpoints.
    const pieces = []
    let start = -1
    for (let index = from; index <= to; index += 1) {
      if (isCheckpoint[index]) {
        if (start >= 0) pieces.push([start, index - 1])
        start = -1
      } else if (start < 0) {
        start = index
      }
    }
    if (start >= 0) pieces.push([start, to])
    for (const piece of pieces) {
      if (sum(tokens, piece[0], piece[1]) < MIN_UNIT_TOKENS) continue
      // Cuts land where a replacement may start AND the previous node ends balanced,
      // so a chunk never splits a tool call from its results and never overshoots the limit.
      const chunks = chunkSpan(piece, tokens, turns, {
        maxChunkTokens: config.maxChunkTokens,
        isCutAt: (index) => (isBalancedBefore === undefined || isBalancedBefore(index)) && (isBalancedAfter === undefined || index === 0 || isBalancedAfter(nodes[index - 1])),
      })
      for (const [chunkStart, chunkEnd] of chunks) {
        // A candidate boundary that starts inside a tool pair (the previous task's
        // close result) is moved past the pair; one that ends inside is trimmed back.
        let chunkFrom = chunkStart
        while (chunkFrom < chunkEnd && isBalancedBefore !== undefined && !isBalancedBefore(chunkFrom)) chunkFrom += 1
        let chunkTo = chunkEnd
        while (chunkTo > chunkFrom && isBalancedAfter !== undefined && !isBalancedAfter(nodes[chunkTo])) chunkTo -= 1
        // A chunk that is still unbalanced (a lone close result whose call sits in
        // the previous task's last node) cannot be a unit: it folds later with the
        // gap behind it, once the protected window has moved past it.
        if (isBalancedBefore !== undefined && !isBalancedBefore(chunkFrom)) continue
        if (isBalancedAfter !== undefined && !isBalancedAfter(nodes[chunkTo])) continue
        const size = sum(tokens, chunkFrom, chunkTo)
        if (size < MIN_UNIT_TOKENS) continue
        // Every piece of a split task carries its start seq, so ids stay unique
        // whether the cuts came from checkpoints or from the chunk limit.
        const segmented = pieces.length > 1 || chunks.length > 1 || candidate.kind === 'task-segment' || candidate.kind === 'task-partial'
        units.push({
          id: candidate.taskId === null ? `gap-${nodes[chunkFrom]}` : `${candidate.taskId}${segmented ? `#${nodes[chunkFrom]}` : ''}`,
          kind: candidate.kind === 'task-partial' ? 'task-partial' : candidate.kind === 'task' && chunks.length > 1 ? 'task-segment' : candidate.kind,
          taskId: candidate.taskId,
          title: candidate.title,
          fromSeq: nodes[chunkFrom],
          toSeq: nodes[chunkTo],
          fromPos: chunkFrom,
          toPos: chunkTo,
          tokens: size,
          excerpt: excerptOf(chunkFrom, chunkTo, eventOf),
        })
      }
    }
  }

  // Large tool results from exempt tools may fold even inside the protected window.
  // The result node alone is the unit; it is only emitted when it is a balanced
  // region by itself (programmatic tool calls merge the call into the result).
  for (let index = Math.max(protectedFrom, 1); index < n; index += 1) {
    const event = eventOf(nodes[index])
    if (event?.type !== 'tool/result') continue
    const name = toolNameAt?.(index) ?? null
    if (!EXEMPT_TOOLS.has(name)) continue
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

  // Re-fold groups: runs of checkpoints with nothing foldable in between, cut to the configured size.
  const refoldGroups = []
  let run = []
  const flush = () => {
    for (let offset = 0; offset < run.length; offset += config.refoldGroupSize) {
      const group = run.slice(offset, offset + config.refoldGroupSize)
      if (group.length < 2 || sum(tokens, group[0], group[group.length - 1]) < MIN_REFOLD_GROUP_TOKENS) continue
      refoldGroups.push({
        id: `fold-${nodes[group[0]]}`,
        kind: 'summary-group',
        taskId: null,
        title: `再折叠（${group.length} 条摘要）`,
        fromSeq: nodes[group[0]],
        toSeq: nodes[group[group.length - 1]],
        fromPos: group[0],
        toPos: group[group.length - 1],
        tokens: sum(tokens, group[0], group[group.length - 1]),
      })
    }
    run = []
  }
  // A run continues through checkpoints and through leftovers too small to fold
  // on their own (a close result, a create call): those fold with the group.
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
      if (isSystemHead[next] || tokens[next] >= MIN_UNIT_TOKENS) break
      next += 1
    }
    flush()
    index = next
  }

  return { protectedFrom, level, units, refoldGroups }
}

/** Units the `compress` tool may accept right now, keyed by id. */
export function unitIndex(plan) {
  return new Map(plan.units.map((unit) => [unit.id, unit]))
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
