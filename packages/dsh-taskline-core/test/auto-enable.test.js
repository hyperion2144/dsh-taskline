/**
 * One-shot Timeline auto-enable (ADR timeline §6.6): the branch table over the
 * plugin manager's answers, and that every branch that touched the profile
 * recorded the attempt exactly once.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { TIMELINE_BUNDLE, ensureTimeline, timelinePresent } from '../src/host/auto-enable.js'

const host = (pluginManager, timeline) => ({
  get: (id) => (id === 'pluginManager' ? pluginManager : id === 'timeline' ? timeline : undefined),
})

const logger = () => {
  const lines = []
  return { lines, log: (level, message) => lines.push(`${level}: ${message}`) }
}

const tracker = () => {
  const calls = []
  return { calls, mark: () => calls.push('mark') }
}

test('no plugin manager means unavailable and no profile writes', async () => {
  const t = tracker()
  const state = await ensureTimeline(host(undefined), { mark: t.mark })
  assert.equal(state, 'unavailable')
  assert.deepEqual(t.calls, [])
})

test('an already enabled bundle marks the one-shot spent', async () => {
  const enabled = []
  const t = tracker()
  const l = logger()
  const manager = { listBundles: async () => [{ name: TIMELINE_BUNDLE, enabled: true }] }
  const state = await ensureTimeline(host(manager), { enable: (name) => { enabled.push(name) }, mark: t.mark, log: l.log })
  assert.equal(state, 'present')
  assert.deepEqual(enabled, [])
  assert.deepEqual(t.calls, ['mark'])
})

test('an unselected bundle is enabled once and the attempt recorded', async () => {
  const enabled = []
  const t = tracker()
  const manager = { listBundles: async () => [{ name: TIMELINE_BUNDLE, enabled: false }] }
  const state = await ensureTimeline(host(manager), { enable: (name) => { enabled.push(name) }, mark: t.mark })
  assert.equal(state, 'enabled')
  assert.deepEqual(enabled, [TIMELINE_BUNDLE])
  assert.deepEqual(t.calls, ['mark'])
})

test('a spent one-shot never re-enables a bundle the user turned off', async () => {
  const enabled = []
  const t = tracker()
  const manager = { listBundles: async () => [{ name: TIMELINE_BUNDLE, enabled: false }] }
  const state = await ensureTimeline(host(manager), { attempted: true, enable: (name) => { enabled.push(name) }, mark: t.mark })
  assert.equal(state, 'declined')
  assert.deepEqual(enabled, [])
  assert.deepEqual(t.calls, [])
})

test('an enable failure is recorded, not retried', async () => {
  const t = tracker()
  const l = logger()
  const manager = { listBundles: async () => [{ name: TIMELINE_BUNDLE, enabled: false }] }
  const state = await ensureTimeline(host(manager), { enable: async () => { throw new Error('bundle layer failed') }, mark: t.mark, log: l.log })
  assert.equal(state, 'failed')
  assert.deepEqual(t.calls, ['mark'])
  assert.ok(l.lines.some((line) => line.includes('bundle layer failed')))
})

test('a host without the bundle records the attempt and warns', async () => {
  const enabled = []
  const t = tracker()
  const l = logger()
  const manager = { listBundles: async () => [{ name: '@deepseek-ai/dsh-other', enabled: false }] }
  const state = await ensureTimeline(host(manager), { enable: (name) => { enabled.push(name) }, mark: t.mark, log: l.log })
  assert.equal(state, 'missing')
  assert.deepEqual(enabled, [])
  assert.deepEqual(t.calls, ['mark'])
  assert.ok(l.lines.some((line) => line.includes('not available')))
})

test('timelinePresent is true only when the service answers stateOf', () => {
  assert.equal(timelinePresent(host(undefined, { stateOf: () => null })), true)
  assert.equal(timelinePresent(host(undefined, {})), false)
  assert.equal(timelinePresent(host(undefined, null)), false)
  assert.equal(timelinePresent(host(undefined, undefined)), false)
})
