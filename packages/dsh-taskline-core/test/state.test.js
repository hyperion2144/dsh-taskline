import test from 'node:test'
import assert from 'node:assert/strict'

import { foldTaskEvents, requestable } from '../src/model/index.js'
import { describeSidebarChanges } from '../src/host/changes.js'
import { currentLanguage, fill, publishLocale } from '../src/host/i18n.js'
import { texts, trackingInstructions } from '../src/host/i18n.js'
import { lastStateRow, stateRowDue, taskStateText } from '../src/host/state-text.js'
import { tasklineWire } from '../src/projection/view.js'
import { REQUEST_WAIT_MS, planControl } from '../src/host/control.js'
import { resolveConfig } from '../src/settings/index.js'

const B = (anchorSeq) => ({ atSeq: anchorSeq, anchorSeq })

test('sidebar changes are described with their from-state and only after `since`', () => {
  const events = [
    { seq: 2, op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(2) } },
    { seq: 9, op: 'patch', id: 't-1', atSeq: 9, changes: { status: 'paused' }, source: 'sidebar' },
    { seq: 12, op: 'patch', id: 't-1', atSeq: 12, changes: { note: 'wait for the API' }, source: 'sidebar' },
    { seq: 15, op: 'patch', id: 't-1', atSeq: 15, changes: { note: 'model wrote this' } },
    { seq: 18, op: 'patch', id: 't-1', atSeq: 18, changes: { status: 'blocked' }, source: 'sidebar' },
    { seq: 20, op: 'close', id: 't-1', atSeq: 20, status: 'retired', end: B(20), source: 'sidebar' },
  ]
  assert.deepEqual(describeSidebarChanges(events), [
    '~ t-1 「one」: status active → paused',
    '~ t-1 「one」: note: 「wait for the API」',
    '~ t-1 「one」: status paused → blocked',
    '~ t-1 「one」: status blocked → retired',
  ])
  assert.deepEqual(describeSidebarChanges(events, { since: 12 }), [
    '~ t-1 「one」: status paused → blocked',
    '~ t-1 「one」: status blocked → retired',
  ])
})

test('the state text carries sidebar changes first; with Timeline on it lists no tasks', () => {
  const tree = foldTaskEvents([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(2) } }])
  const text = taskStateText(tree, { notes: ['~ t-1 「one」: status active → paused'], t: texts() })
  const lines = text.split('\n')
  assert.match(lines[0], /Changes the user made from the sidebar/)
  assert.equal(lines[1], '- ~ t-1 「one」: status active → paused')
  // Timeline's own plan snapshot lists the tasks (ADR timeline §6.3 layer 2):
  // the state text carries only the changes, the closing rule and no tool hint
  // for a tool the Timeline mode does not register.
  assert.match(text, /timeline_tasks/)
  assert.ok(!text.includes('task_tasks'), 'no legacy tool name leaks into the Timeline mode')
  assert.ok(!/\[active\]/.test(text), 'no task list in the Timeline mode')
  // The degraded mode keeps the full task list with the legacy hints.
  const degraded = taskStateText(tree, { t: texts(), timeline: false })
  assert.match(degraded, /Started taskline tasks:\n- t-1: one \[active\]/)
  // Without notes the text is unchanged from before, so the per-turn dedupe holds.
  assert.equal(taskStateText(tree, { t: texts() }), taskStateText(tree, { notes: [], t: texts() }))
  assert.ok(!taskStateText(tree, { t: texts() }).includes('sidebar'))
})

test('a degraded state text leads with the timeline-absent line and the base keeps it stable', () => {
  const tree = foldTaskEvents([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(2) } }])
  const degraded = taskStateText(tree, { t: texts(), timeline: false })
  assert.match(degraded.split('\n')[0], /Timeline is not enabled/)
  // The degraded line is part of the base text, so the per-turn dedupe holds
  // and the row is not re-injected on every turn (review #77).
  assert.equal(taskStateText(tree, { t: texts(), timeline: false }), taskStateText(tree, { notes: [], t: texts(), timeline: false }))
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
  assert.match(texts('zh').state.started, /进行中的任务/)
  assert.match(texts('en').state.started, /Started taskline tasks/)
  assert.equal(fill('{a} and {b}', { a: 1, b: 'x' }), '1 and x')
})

test('a change that alters nothing yields no line', () => {
  const events = [
    { seq: 2, op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(2) } },
    { seq: 9, op: 'patch', id: 't-1', atSeq: 9, changes: { status: 'active' }, source: 'sidebar' },
    { seq: 12, op: 'patch', id: 't-1', atSeq: 12, changes: { status: 'paused' }, source: 'sidebar' },
    { seq: 15, op: 'patch', id: 't-1', atSeq: 15, changes: { status: 'paused' }, source: 'sidebar' },
  ]
  assert.deepEqual(describeSidebarChanges(events), ['~ t-1 「one」: status active → paused'])
})

test('a sidebar pause or continue is planned as a request with the message the model reads, and a waiting one is not sent twice', () => {
  const created = { op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: { atSeq: 1, anchorSeq: 1 } } }
  let tree = foldTaskEvents([created])
  const planned = planControl(tree, { action: 'pause', id: 't-1' }, { now: 5000 })
  assert.equal(planned.ok, true)
  assert.deepEqual([planned.value.event.op, planned.value.event.id, planned.value.event.action, planned.value.event.at, planned.value.waiting], ['request', 't-1', 'pause', 5000, null])
  // The message names the task and says what to do and how the user sees it.
  const t = texts()
  assert.ok(planned.value.message.includes(t.control.title))
  assert.ok(planned.value.message.includes('t-1'))
  assert.ok(planned.value.message.includes(t.control.pause))
  assert.ok(planned.value.message.includes(t.control.reply))
  // Recorded and waiting: within the window the same request is handed back, nothing new is planned.
  tree = foldTaskEvents([created, { ...planned.value.event, atSeq: 3 }])
  const again = planControl(tree, { action: 'pause', id: 't-1' }, { now: 6000 })
  assert.equal(again.ok, true)
  assert.deepEqual([again.value.waiting.atSeq, again.value.event], [3, null])
  // Past the window a new one is planned; once the task moved, at once.
  assert.equal(planControl(tree, { action: 'pause', id: 't-1' }, { now: 6000 + REQUEST_WAIT_MS }).value.event.action, 'pause')
  const paused = foldTaskEvents([created, { ...planned.value.event, atSeq: 3 }, { op: 'patch', id: 't-1', atSeq: 4, changes: { status: 'paused' } }])
  assert.equal(planControl(paused, { action: 'resume', id: 't-1' }, { now: 6000 }).value.event.action, 'resume')
  // What is already so, or closed, is not requestable; neither is an unknown task or action.
  assert.equal(planControl(paused, { action: 'pause', id: 't-1' }, { now: 6000 }).error.code, 'taskline/not-requestable')
  assert.equal(planControl(tree, { action: 'resume', id: 't-1' }, { now: 6000 }).error.code, 'taskline/not-requestable')
  assert.equal(planControl(foldTaskEvents([created, { op: 'close', id: 't-1', atSeq: 2, status: 'done', end: { atSeq: 2, anchorSeq: 2 } }]), { action: 'pause', id: 't-1' }, { now: 6000 }).error.code, 'taskline/not-requestable')
  assert.equal(planControl(tree, { action: 'pause', id: 't-9' }, { now: 6000 }).error.code, 'taskline/unknown-task')
  assert.equal(planControl(tree, { action: 'finish', id: 't-1' }, { now: 6000 }).error.code, 'taskline/bad-request')
  // The state injection lists what is waiting until the task's status moves.
  const waiting = taskStateText(tree, { t })
  assert.ok(waiting.includes(t.state.requests))
  assert.ok(waiting.includes('t-1'))
  assert.equal(taskStateText(paused, { t }).includes(t.state.requests), false)
})

test('the RPC request branch records the request, hands it to the model and answers with the task list; a waiting one is not sent twice (#73)', async () => {
  const { handleTasklineRpc } = await import('../src/host/rpc.js')
  const { TASK_EVENT_TYPE } = await import('../src/model/events.js')
  // An in-memory log: the surface the tree is folded against, then the records.
  const log = [{ seq: 1, type: 'user/message', data: { role: 'user', content: [] } }]
  const session = { id: 's1', get seq() { return log.length + 1 }, snapshotEvents: () => [...log], surface: { nodes: [1] } }
  const delivered = []
  const deps = {
    scope: { sessions: new Map([['s1', session]]) },
    settingsOf: () => ({ nesting: { maxDepth: 0 } }),
    pressureOf: async () => null,
    deliver: (_session, text) => { delivered.push(text); return true },
    read: () => log.filter((event) => event.type === TASK_EVENT_TYPE).map((event) => ({ seq: event.seq, ...event.data })),
    append: (_session, event) => { log.push({ seq: log.length + 1, type: TASK_EVENT_TYPE, data: event }) },
  }
  const rpc = handleTasklineRpc(deps)
  const owner = { principal: { kind: 'owner' } }
  const created = await rpc('patch', { sessionId: 's1', patches: [{ title: 'one' }] }, undefined, owner)
  assert.equal(created.ok, true)
  const first = await rpc('request', { sessionId: 's1', action: 'pause', id: 't-1' }, undefined, owner)
  assert.equal(first.ok, true)
  assert.equal(first.value.dispatch, true)
  assert.deepEqual([first.value.request.id, first.value.request.action, first.value.request.outcome, first.value.request.delivery], ['t-1', 'pause', 'pending', 'accepted'])
  // The task list comes back with the answer.
  assert.deepEqual(first.value.tasks.map((task) => [task.id, task.status]), [['t-1', 'active']])
  assert.equal(delivered.length, 1)
  // The log holds the request and its delivery.
  const ops = log.filter((event) => event.type === TASK_EVENT_TYPE).map((event) => event.data.op)
  assert.deepEqual(ops.slice(-2), ['request', 'request-delivery'])
  // Within the window the same request is handed back as waiting, not recorded or sent again.
  const again = await rpc('request', { sessionId: 's1', action: 'pause', id: 't-1' }, undefined, owner)
  assert.equal(again.ok, true)
  assert.equal(again.value.dispatch, false)
  assert.equal(again.value.request.atSeq, first.value.request.atSeq)
  assert.equal(delivered.length, 1)
  assert.equal(log.filter((event) => event.type === TASK_EVENT_TYPE && event.data.op === 'request').length, 1)
  // What is not requestable is an error, not a crash.
  const closed = await rpc('patch', { sessionId: 's1', patches: [{ id: 't-1', status: 'done' }] }, undefined, owner)
  assert.equal(closed.ok, true)
  const refused = await rpc('request', { sessionId: 's1', action: 'resume', id: 't-1' }, undefined, owner)
  assert.equal(refused.ok, false)
  assert.equal(refused.error.code, 'taskline/not-requestable')
})

test('the wire lists what each task may be asked for, so the panel shows the buttons the host accepts', () => {
  const created = { seq: 1, op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: { atSeq: 1, anchorSeq: 1 } } }
  const at = (seq, status) => ({ seq, op: 'patch', id: 't-1', atSeq: seq, changes: { status }, source: 'sidebar' })
  const listed = (events) => tasklineWire([created, ...events]).tasks.find((task) => task.id === 't-1').requestable.sort()
  // A created root task is active at once; only planned subtasks are pending.
  assert.deepEqual(listed([]), ['blocked', 'done', 'pause', 'retire'])
  assert.deepEqual(listed([at(2, 'active')]), ['blocked', 'done', 'pause', 'retire'])
  assert.deepEqual(listed([at(2, 'active'), at(3, 'blocked')]), ['done', 'pause', 'resume', 'retire'])
  assert.deepEqual(listed([at(2, 'active'), at(3, 'paused')]), ['blocked', 'done', 'resume', 'retire'])
})

test('what the sidebar may ask for depends on the task\x27s status now', () => {
  for (const status of ['pending', 'active', 'paused', 'blocked', 'done', 'retired']) {
    assert.deepEqual(
      ['start', 'done', 'pause', 'resume', 'blocked', 'retire', 'reopen'].filter((action) => requestable(action, status)).sort(),
      {
        pending: ['done', 'pause', 'blocked', 'retire', 'start'],
        active: ['done', 'pause', 'blocked', 'retire'],
        paused: ['done', 'blocked', 'retire', 'resume'],
        blocked: ['done', 'pause', 'retire', 'resume'],
        done: ['reopen'],
        retired: ['reopen'],
      }[status].sort(),
      status,
    )
  }
})

test('the task-state row goes in at the session\'s first step and at the step the visible state moved, like the harness\'s runtime context; after a restart the last row in the log is the memory', () => {
  // Nothing the model can see yet: the session's opening row is due, even for an empty tree.
  assert.equal(stateRowDue({ opening: true, changed: true, notes: [] }), true)
  // The same state on a later step: no row (review #77).
  assert.equal(stateRowDue({ opening: true, changed: false, notes: [] }), false)
  // A task moved (or a control request is waiting, or the last row was folded): the
  // row goes in at this step, whichever it is — not held for the next turn's opening.
  assert.equal(stateRowDue({ opening: true, changed: true, notes: [] }), true)
  assert.equal(stateRowDue({ opening: false, changed: true, notes: [] }), true)
  // A sidebar change is announced the same way, at whatever step it arrives.
  assert.equal(stateRowDue({ opening: false, changed: false, notes: ['~ t-1 「one」: title'] }), true)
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
