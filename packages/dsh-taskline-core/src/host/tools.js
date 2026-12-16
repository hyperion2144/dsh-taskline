/**
 * Model-facing fold tools: task_read.
 *
 * 0.3.0 keeps one model-facing tool here. Task creation, status and notes live
 * in Timeline's tools (timeline_tree / timeline_tasks); task_read answers
 * unit queries — the step list, the cut boundaries and the span a split or a
 * fold must respect — and gaps answer the same way as `gap-<seq>`.
 */
// The host loader has been leaving this file's static import bindings unset
// while the imported modules themselves evaluate fine (dynamic import works,
// isolated host 2026-12-17). Top-level awaited dynamic imports resolve through
// the same graph and land as plain locals, which the loader links reliably
// (v0.2's records.js carried a top-level await and loaded fine).
const [{ positionOf, surfaceSeqs, turnLayout }, { eventAt, messageText }, { buildTree }, { texts }, { unitIndex }, { charsOf }] = await Promise.all([
  import('../attribution/index.js'),
  import('../attribution/anchors.js'),
  import('../records.js'),
  import('./i18n.js'),
  import('../units/index.js'),
  import('../units/chars.js'),
])

/** How many steps one page of a unit's step list holds; `offset` pages the rest. */
export const STEP_PAGE = 400
/** How much of a step the list quotes: enough to tell what the work there was about. */
export const EXCERPT_CHARS = 160

/**
 * What one step of a unit's step list shows (transition measure for review
 * #108): rows whose plan excerpt is empty — tool calls, tool results,
 * checkpoints — get a line the model can still recognize. A checkpoint shows
 * its first `## <unitId>` heading (the summary's title line), a tool call its
 * tool name, a result its tool name.
 */
function stepExcerpt(event, position, plan, toolNames) {
  const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim()
  const fromPlan = clean(plan.excerptAt?.(position, position) ?? '').replace(/^「|」$/g, '')
  if (fromPlan !== '') return fromPlan.slice(0, EXCERPT_CHARS)
  const type = event?.type
  if (type === 'user/message' && event.data?.source?.kind === 'compact-checkpoint') {
    const content = event.data?.content
    const text = typeof content === 'string' ? content : Array.isArray(content) ? content.map((block) => (block?.type === 'text' ? String(block.text ?? '') : '')).join('\n') : ''
    const heading = /^##\s+.*$/m.exec(text)?.[0]
    if (heading !== undefined) return clean(heading).slice(0, EXCERPT_CHARS)
  }
  if (type === 'tool/call' || type === 'tool/result') {
    // The call event carries its own name; a result looks its call up in the
    // callId→name table built once per task_read (review #111 — one pass over
    // the events per call, never per row).
    const name = type === 'tool/call'
      ? event.data?.name ?? null
      : toolNames.get(event.data?.message?.toolCallId ?? event.data?.callId) ?? null
    return clean(`${type === 'tool/call' ? '调用' : '结果'} ${name ?? '未知工具'}`).slice(0, EXCERPT_CHARS)
  }
  return ''
}

const outputFor = (schema) => ({ schema, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] })


/**
 * The seqs a split may end a part at (review #105/#107): cut points among the
 * steps, never past `splitEnd` — the seq the LAST part must end at. A task's
 * fold unit reaches a few results past the task's own end (the ones completing
 * its last tool pair), and the split check refuses ends past that end, so the
 * steps after it are not offered; splitEnd itself is always offered, even when
 * it is no step's seq.
 */
export function boundariesOf(steps, splitEnd) {
  const list = (Array.isArray(steps) ? steps : [])
    .filter((step) => step.canCut !== false && Number(step.seq) <= splitEnd)
    .map((step) => Number(step.seq))
  if (!list.includes(splitEnd)) list.push(splitEnd)
  return list
}

/**
 * The real character count of a span (ADR 0021): the unit ceiling is a
 * document measure, not a token price — the foldable list and the close guard
 * must state the size the provider counts.
 */
export { charsOf }



/**
 * @param deps.planOf(session, tree) unit plan
 * @param deps.isBalancedAfter(session, seq) whether a cut may END at the seq
 */
export function createTaskTools(deps) {
  // One planner run per tool call: `planOf` walks the whole surface, so calling
  // it per unit query kept long sessions seconds slow.
  const plans = new WeakMap()
  const planOnce = (session, tree) => {
    const cached = plans.get(tree)
    if (cached !== undefined) return cached
    const plan = deps.planOf(session, tree)
    plans.set(tree, plan)
    return plan
  }
  const taskRead = {
    name: 'task_read',
    description: texts().tools.task_read,
    // `offset` pages a unit's step list: a unit may hold more steps than one page
    // shows, and a step the model cannot see is a split boundary it cannot name.
    parameters: { type: 'object', additionalProperties: false, properties: { unitId: { type: 'string' }, offset: { type: 'number' } } },
    output: outputFor({ type: 'object' }),
    async execute(args, exec) {
      if (exec.agent === undefined) throw new Error('taskline: no agent for task_read')
      const session = exec.agent.session
      const tree = buildTree(session)
      const plan = planOnce(session, tree)
      // No unitId: the current plan's foldable units (PR review, issue 2). The unit
      // ids only came from the compress prompt; when a stale prompt is silent the
      // model still needs an authoritative list to pick from.
      if (typeof args?.unitId !== 'string' || args.unitId.length === 0) {
        return {
          units: (plan.units ?? []).map((unit) => ({
            unitId: unit.id,
            title: typeof unit.title === 'string' ? unit.title : '',
            kind: unit.kind ?? 'task',
            tokens: Number.isFinite(unit.tokens) ? unit.tokens : null,
            taskId: typeof unit.taskId === 'string' ? unit.taskId : null,
          })),
        }
      }
      // One unit on demand: its turn list, so the model can draw split parts by
      // seq without guessing (ADR 0021). The engine never cuts a unit itself.
      if (typeof args?.unitId === 'string' && args.unitId.length > 0) {
        const nodes = surfaceSeqs(session)
        const { turns } = turnLayout(session)
        // callId→tool name, built in one pass over the events and shared by every
        // step row's excerpt (review #111 — one pass per call, never per row).
        const toolNames = new Map()
        for (const other of session.snapshotEvents?.() ?? []) {
          if (other?.type === 'tool/call' && typeof other.data?.callId === 'string') toolNames.set(other.data.callId, other.data?.name ?? null)
        }
        // A unit by its name; a task that is not foldable yet (open, or closed but
        // waiting for a split) answers too — both are exactly what the model needs
        // the turn list for (review #82). A name may come in three shapes: the id
        // itself, the id with a seq tail (`t-151#10022`, which segment of a split
        // task), and a gap unit's `gap-<seq>`. A bare seq tail can land on an
        // unrelated re-fold group, so unitIndex resolves the tail explicitly
        // (review #103); ignoring tails answered every per-segment read with the
        // task's first segment (this session, t-27).
        const baseId = String(args.unitId).includes('#') ? String(args.unitId).split('#')[0] : String(args.unitId)
        const unit = unitIndex(plan).get(args.unitId)
        const task = unit === undefined ? tree.tasks.get(baseId) : undefined
        if (unit === undefined && task === undefined) {
          return { unitId: args.unitId, found: false }
        }
        // The range shown, and the range the split check covers, come from one
        // place (review #88): the unit's own span first — the task's anchors may
        // already have been replaced by a fold, in which case the task-span
        // relocation below is what still finds the content (#103).
        const spanTaskId = unit?.taskId ?? task?.id ?? null
        const spanTask = spanTaskId === null ? undefined : tree.tasks.get(spanTaskId)
        const span = unit !== undefined
          ? { fromSeq: unit.fromSeq, toSeq: unit.toSeq, kind: unit.kind }
          : spanTask !== undefined
            ? {
              fromSeq: Number(spanTask.start?.anchorSeq),
              toSeq: Number.isFinite(Number(spanTask.end?.anchorSeq)) ? Number(spanTask.end.anchorSeq) : nodes[nodes.length - 1],
            }
            : unit
        // A task's own anchors leave the surface once earlier history is folded:
        // relocate them the way every other reader does, or the whole unit reads
        // as empty (its start seq is inside an earlier checkpoint).
        const fromPos = positionOf(session, span.fromSeq, 'start')
        const toPos = positionOf(session, span.toSeq)
        const rows = []
        const start = Math.min(fromPos, toPos)
        const end = Math.max(fromPos, toPos)
        for (let position = start; position <= end && position >= 0; position += 1) {
          const turn = turns[position] ?? null
          const size = plan.tokens?.[position] ?? 0
          const last = rows[rows.length - 1]
          if (last !== undefined && last.turn === turn) {
            last.toSeq = nodes[position]
            last.tokens += size
            last.messages += 1
          } else {
            rows.push({ turn, fromSeq: nodes[position], toSeq: nodes[position], tokens: size, messages: 1 })
          }
        }
        const steps = []
        let cumulative = 0
        for (let position = start; position <= end && position >= 0; position += 1) {
          const seq = nodes[position]
          const event = eventAt(session, seq)
          const size = messageText(event).length
          cumulative += size
          steps.push({
            seq,
            kind: event?.type === 'tool/result' ? 'tool' : event?.type === 'user/message' ? 'user' : event?.type === 'assistant/message' ? 'assistant' : 'row',
            chars: size,
            cumulativeChars: cumulative,
            // The one coordinate every boundary is chosen in: this step's index on the
            // surface. Seqs are identities and their numbers do not follow the surface,
            // so a caller that picks a boundary by looking at seqs picks the wrong node.
            position,
            // Whether a split may END here (review #105): a step whose end leaves a
            // tool call without its result cannot be a boundary; the split check
            // refuses it, so the list says so up front.
            ...(typeof deps.isBalancedAfter === 'function' ? { canCut: deps.isBalancedAfter(session, seq) } : {}),
            excerpt: stepExcerpt(event, position, plan, toolNames),
          })
        }
        // The seqs a split may END a part at, at the top of the answer: the model
        // copies one instead of guessing a boundary (review #105). The list stops at
        // splitEnd (review #107): the task's own end — the fold unit may reach a
        // few results past it, and the split check refuses ends past that end.
        const splitEnd = Number.isFinite(Number(spanTask?.end?.anchorSeq)) ? Number(spanTask.end.anchorSeq) : Number(span.toSeq)
        const boundaries = boundariesOf(steps, splitEnd)
        // One char count for both surfaces (review #91): computed here, over the
        // same range the split check covers.
        const chars = charsOf(session)(span.fromSeq, span.toSeq)
        return {
          unitId: args.unitId,
          boundaries,
          splitEnd,
          found: true,
          kind: span.kind ?? unit?.kind ?? 'task',
          taskId: spanTaskId ?? span.taskId ?? unit?.taskId ?? null,
          title: spanTask?.title ?? span.title ?? unit?.title ?? task?.title ?? '',
          fromSeq: span.fromSeq,
          toSeq: span.toSeq,
          tokens: Number.isFinite(unit?.tokens) ? unit.tokens : null,
          chars: Number.isFinite(chars) ? chars : null,
          turns: rows.slice(0, 40),
          turnsOmitted: Math.max(0, rows.length - 40),
          // Steps, one page at a time (review #97): an omitted step is a boundary the
          // model cannot name, so the list pages instead of being capped silently.
          ...(() => {
            const stepOffset = Number.isSafeInteger(args?.offset) && args.offset > 0 ? args.offset : 0
            const page = steps.slice(stepOffset, stepOffset + STEP_PAGE)
            const next = stepOffset + STEP_PAGE < steps.length ? stepOffset + STEP_PAGE : null
            // The seqs a split may END a part at, straight off the same page: the
            // model copies one instead of guessing and being refused (review #105).
            const boundaries = page.filter((step) => step.canCut !== false).map((step) => step.seq)
            return {
              steps: page,
              stepsTotal: steps.length,
              boundaries,
              ...(stepOffset > 0 ? { offset: stepOffset } : {}),
              ...(next === null ? {} : { nextOffset: next, stepsOmitted: steps.length - next }),
            }
          })(),
        }
      }
      throw new Error('task_read needs a unitId: a unit from the compress prompt (for example "t-3" or "gap-42"), a task id, or the same id with a seq tail ("t-3#120")')
    },
  }

  return [taskRead]
}

