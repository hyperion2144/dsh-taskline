/**
 * The timeline discipline guard (0.3.0, ADR timeline): the one rule the official
 * Timeline plugin lacks — at most one task in progress, started and finished in
 * separate updates, never born finished. Timeline's own tools write the records;
 * taskline derives attribution and folding from them, so a batch that checks off
 * three pending tasks would melt three summaries into one gap summary.
 *
 * Pure here so the rules are unit-tested without the runtime; host/index.js
 * registers it over `ctx.tools.guard` and feeds it the addressed tree's tasks
 * and the raw `tasks` argument of the `timeline_tasks` call. Retirement is
 * exempt everywhere (dropping a plan from pending is legitimate), and group
 * tasks never count as active leaves — their status is derived from children.
 */

/**
 * The status a patch lands on, with Timeline's own precedence
 * (timeline/src/tasks.ts): an explicit status wins; a `done` pair without one
 * reads completed==total as done, >0 as active, else pending; no status and no
 * done keeps the task as it was (a new task lands as pending).
 */
export function landedStatus(before, patch) {
  if (patch.status !== undefined) return patch.status
  if (patch.done !== undefined) {
    const [completed, total] = patch.done
    if (completed >= total) return 'done'
    if (completed > 0) return 'active'
    return 'pending'
  }
  return before?.status ?? 'pending'
}

/**
 * The violations a batch would create, judged against the tree as it stands
 * plus the patches in flight — the whole batch applies or nothing does, so a
 * legitimate handover (`A` to done, `B` to active) leaves exactly one active
 * leaf and passes. Returns an array of `{ rule, taskIds }`; empty means clean.
 * @param previous the addressed tree's tasks (Timeline records)
 * @param patches the raw `tasks` array of the call, weights untouched
 */
export function guardViolations(previous, patches) {
  const tasks = new Map((Array.isArray(previous) ? previous : []).map((task) => [task.id, task]))
  const after = new Map()
  const created = []
  for (const patch of Array.isArray(patches) ? patches : []) {
    if (patch === null || typeof patch !== 'object' || typeof patch.id !== 'string') continue
    const before = tasks.get(patch.id)
    const status = landedStatus(before, patch)
    after.set(patch.id, { id: patch.id, parent: patch.parent === undefined ? (before?.parent ?? null) : patch.parent, status })
    if (before === undefined) created.push({ id: patch.id, status })
  }
  const violations = []
  // R2: a task that never started cannot be checked off. Retirement lands on
  // `retired`, not `done`, so dropping a plan passes.
  const unstarted = [...after.values()]
    .filter((task) => tasks.get(task.id)?.status === 'pending' && task.status === 'done')
    .map((task) => task.id)
  if (unstarted.length > 0) violations.push({ rule: 'unstarted-done', taskIds: unstarted })
  // R3: a brand-new task cannot be born finished — create pending, then start
  // and finish it in separate updates.
  const bornDone = created.filter((task) => task.status === 'done').map((task) => task.id)
  if (bornDone.length > 0) violations.push({ rule: 'born-done', taskIds: bornDone })
  // R1: at most one leaf in progress. Leaves only: a group's active is derived
  // from its children and is not a violation. Tasks untouched by this batch
  // keep their status; tasks it touches are judged by where they land.
  const childIds = new Set(
    [...tasks.values(), ...after.values()].map((task) => task.parent).filter((parent) => parent !== null && parent !== undefined),
  )
  const leaf = (task) => !childIds.has(task.id)
  const active = new Map(
    [...tasks.values()].filter((task) => task.status === 'active' && leaf(task) && !after.has(task.id)).map((task) => [task.id, task]),
  )
  // Tasks the batch touches count once, at their landed status.
  for (const task of after.values()) {
    if (task.status === 'active' && leaf(task)) active.set(task.id, task)
  }
  if (active.size >= 2) violations.push({ rule: 'multiple-active', taskIds: [...active.keys()].sort() })
  return violations
}

/**
 * The rejection text for a violation list, in the host language. `t` is the
 * host dictionary's `guard` section; ids are sorted for stable text.
 */
export function guardReason(violations, t) {
  const parts = []
  for (const violation of violations) {
    const ids = violation.taskIds.join(', ')
    if (violation.rule === 'multiple-active' && t.multipleActive !== undefined) parts.push(t.multipleActive.replaceAll('{ids}', ids))
    else if (violation.rule === 'unstarted-done' && t.unstartedDone !== undefined) parts.push(t.unstartedDone.replaceAll('{ids}', ids))
    else if (violation.rule === 'born-done' && t.bornDone !== undefined) parts.push(t.bornDone.replaceAll('{ids}', ids))
  }
  return parts.join(' ')
}
