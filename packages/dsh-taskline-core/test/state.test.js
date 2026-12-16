import test from 'node:test'
import assert from 'node:assert/strict'

// Fixture shim: 0.3.0 dropped the 0.2 task-event ops (Timeline derives the
// tree), but these tests describe task layouts as events. This tiny local fold
// builds the same tree shape from them; the production fold only knows the
// engine's own records now (ADR timeline §6.7).
const foldTaskEvents = (events) => {
  const tasks = new Map()
  const order = []
  for (const event of events) {
    if (event.op === 'create') {
      const status = event.task.status ?? 'active'
      const started = status === 'active' || status === 'paused' || status === 'blocked'
      tasks.set(event.task.id, { ...event.task, status, segments: started ? [{ start: event.task.start }] : [], foldedRanges: [], splitInto: [] })
      order.push(event.task.id)
    }
    if (event.op === 'close') {
      const task = tasks.get(event.id)
      if (task === undefined) continue
      task.status = event.status
      task.end = event.end
      if (event.neverStarted !== true) task.segments = [{ start: task.start, end: event.end }]
    }
  }
  return { tasks, order, openRootId: null, folds: [], foldedSpans: [], replaced: null, recalls: [], nudges: [], defers: [], prunes: [], ccrs: [], requests: [], issues: [], error: null }
}
import { currentLanguage, fill, publishLocale } from '../src/host/i18n.js'
import { texts, trackingInstructions } from '../src/host/i18n.js'
import { lastStateRow, stateRowDue, taskStateText } from '../src/host/state-text.js'
import { resolveConfig } from '../src/settings/index.js'

const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })

test('the state text carries violations and the closing rule; with Timeline on it lists no tasks', () => {
  const tree = foldTaskEvents([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(2) } }])
  const text = taskStateText(tree, { t: texts() })
  // Timeline's own plan snapshot lists the tasks (ADR timeline §6.3 layer 2):
  // the state text carries only the closing rule and no tool hint for a tool
  // the Timeline mode does not register.
  assert.match(text, /timeline_tasks/)
  assert.ok(!text.includes('task_tasks'), 'no legacy tool name leaks into the Timeline mode')
  assert.ok(!/\[active\]/.test(text), 'no task list in the Timeline mode')
  // The degraded mode answers with the timeline-absent line alone.
  const degraded = taskStateText(tree, { t: texts(), timeline: false })
  assert.match(degraded, /Timeline is not enabled/)
  assert.ok(!degraded.includes('timeline_tasks'))
  assert.equal(taskStateText(tree, { t: texts(), timeline: false }), degraded)
})

test('a degraded state text leads with the timeline-absent line and the base keeps it stable', () => {
  const tree = foldTaskEvents([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(2) } }])
  const degraded = taskStateText(tree, { t: texts(), timeline: false })
  assert.match(degraded.split('\n')[0], /Timeline is not enabled/)
  // The degraded line is part of the base text, so the per-turn dedupe holds
  // and the row is not re-injected on every turn (review #77).
  assert.equal(taskStateText(tree, { t: texts(), timeline: false }), degraded)
  // The default keeps no degraded line.
  assert.ok(!taskStateText(tree, { t: texts() }).includes('Timeline is not enabled'))
})

test('the system prompt states the summary spec once and points at it; no stale three-section wording', async () => {
  const { readFile } = await import('node:fs/promises')
  const source = await readFile(new URL('../src/host/index.js', import.meta.url), 'utf8')
  const source2 = await readFile(new URL('../src/host/i18n.js', import.meta.url), 'utf8')
  assert.ok(source2.includes('t.summarySpec.long'), 'the prompt interpolates the shared spec')
  assert.ok(source2.includes('Write each summary to the summary spec below.'))
  assert.ok(!source2.includes('用户要求 / 做了什么 / 结论与未完事项'), 'old three-section wording is gone')
  assert.ok(!/at least 50 characters/.test(source2), 'old length wording is gone')
})

test('the prompt carries the Timeline discipline when Timeline is present, folding and recall always (review #46, #47)', () => {
  for (const language of ['en', 'zh']) {
    const t = texts(language)
    // With Timeline: the discipline rules and the rewind self-heal ride along.
    const withTimeline = trackingInstructions(language, { timeline: true })
    assert.match(withTimeline, /ONE task active|只保持一个任务处于 active/)
    assert.match(withTimeline, /set the current one paused|先把当前任务设为 paused/)
    assert.match(withTimeline, /children before parents|先子后父/)
    assert.match(withTimeline, /retire it with timeline_tasks|用 timeline_tasks 把它退役/)
    assert.match(withTimeline, /When to recall|何时取回/)
    assert.match(withTimeline, /recall\(\{ query \}\) without unitId|recall\(\{ query \}\) 不带 unitId/)
    // Without Timeline: no discipline section at all — it names tools that do not exist.
    const without = trackingInstructions(language)
    assert.ok(!without.includes(t.timelineDiscipline), 'no discipline section without Timeline')
    assert.ok(!without.includes(t.ghostTask), 'no ghost-task rule without Timeline')
    assert.match(without, /When to recall|何时取回/)
    assert.match(t.tools.recall, /query alone|只带 query/)
  }
})

test('host texts follow the language: English by default, Chinese after a sync, the locale setting wins unless auto', () => {
  publishLocale('zh-CN')
  assert.equal(currentLanguage('auto'), 'zh')
  assert.equal(currentLanguage('en-US'), 'en')
  publishLocale('en')
  assert.equal(currentLanguage('auto'), 'en')
  assert.match(texts('zh').state.discipline, /任务纪律/)
  assert.match(texts('en').state.discipline, /Taskline discipline/)
})
test('the task-state row goes in at the session\'s first step and at the step the visible state moved, like the harness\'s runtime context; after a restart the last row in the log is the memory', () => {
  // Nothing the model can see yet: the session's opening row is due, even for an empty tree.
  assert.equal(stateRowDue({ opening: true, changed: true }), true)
  // The same state on a later step: no row (review #77).
  assert.equal(stateRowDue({ opening: true, changed: false }), false)
  // A task moved (or the last row was folded): the row goes in at this step.
  assert.equal(stateRowDue({ opening: true, changed: true }), true)
  assert.equal(stateRowDue({ opening: false, changed: true }), true)
  // The setting asks for the first version's rhythm: a row at every turn's opening, changed or not.
  assert.equal(stateRowDue({ opening: true, changed: false, notes: [], everyTurn: true }), true)
  assert.equal(stateRowDue({ opening: false, changed: false, notes: [], everyTurn: true }), false)
  // Off by default: the session's opening row and the changes are what the model gets.
  assert.deepEqual(resolveConfig(undefined).state, { everyTurn: false })
  const row = (seq, form, state) => ({ seq, type: 'user/message', data: { source: { kind: 'taskline', form, state }, content: [{ type: 'text', text: `${state}\nnotes` }] } })
  // The memory is the state text without the notes, not the row's whole text.
  assert.deepEqual(lastStateRow([row(4, 'snapshot', 'a'), { seq: 5, type: 'assistant/message', data: {} }, row(8, 'notice', 'nudge'), row(12, 'snapshot', 'b')]), { seq: 12, base: 'b' })
  assert.equal(lastStateRow([]), undefined)
  // Rows of other kinds (a nudge, a control request) are not the state.
  assert.equal(lastStateRow([row(8, 'notice', 'nudge')]), undefined)
  // A row a fold took off the surface tells the model nothing any more.
  assert.deepEqual(lastStateRow([row(4, 'snapshot', 'a'), row(12, 'snapshot', 'b')], (seq) => seq === 4), { seq: 12, base: undefined })
})
