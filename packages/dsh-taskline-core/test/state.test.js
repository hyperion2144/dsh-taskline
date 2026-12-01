import test from 'node:test'
import assert from 'node:assert/strict'

import { foldTaskEvents } from '../src/model/index.js'
import { describeSidebarChanges } from '../src/host/changes.js'
import { currentLanguage, fill, publishLocale } from '../src/host/i18n.js'
import { texts } from '../src/host/i18n.js'
import { taskStateText } from '../src/host/state-text.js'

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

test('the state text carries sidebar changes first and keeps the task lines', () => {
  const tree = foldTaskEvents([{ op: 'create', task: { id: 't-1', parentTaskId: null, title: 'one', start: B(2) } }])
  const text = taskStateText(tree, { notes: ['~ t-1 「one」: status active → paused'], t: texts() })
  const lines = text.split('\n')
  assert.match(lines[0], /Changes the user made from the sidebar/)
  assert.equal(lines[1], '- ~ t-1 「one」: status active → paused')
  assert.match(text, /Started taskline tasks:\n- t-1: one \[active\]/)
  // Without notes the text is unchanged from before, so the per-turn dedupe holds.
  assert.equal(taskStateText(tree, { t: texts() }), taskStateText(tree, { notes: [], t: texts() }))
  assert.ok(!taskStateText(tree, { t: texts() }).includes('sidebar'))
})

test('the system prompt states the summary spec once and points at it; no stale three-section wording', async () => {
  const { readFile } = await import('node:fs/promises')
  const source = await readFile(new URL('../src/host/index.js', import.meta.url), 'utf8')
  const source2 = await readFile(new URL('../src/host/i18n.js', import.meta.url), 'utf8')
  assert.ok(source.includes('t.summarySpec.long'), 'the prompt interpolates the shared spec')
  assert.ok(source2.includes('Write each summary to the summary spec below.'))
  assert.ok(!source2.includes('用户要求 / 做了什么 / 结论与未完事项'), 'old three-section wording is gone')
  assert.ok(!/at least 50 characters/.test(source2), 'old length wording is gone')
})

test('the prompt says when to plan and when to recall, in both languages (review #46, #47)', () => {
  for (const language of ['en', 'zh']) {
    const t = texts(language)
    const prompt = `${t.tracking}\n${t.ghostTask}\n${t.summarySpec.long}\n\n${t.trackingTail}`
    assert.match(prompt, /several deliverables|多个交付物/)
    assert.match(prompt, /restart|重启/)
    assert.match(prompt, /reopen|重开/)
    assert.match(prompt, /children before parents|先子后父/)
    assert.match(prompt, /sibling planned root tasks|同级规划根任务/)
    assert.match(prompt, /When to recall|何时取回/)
    assert.match(prompt, /recall\(\{ query \}\) without unitId|recall\(\{ query \}\) 不带 unitId/)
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
