import test from 'node:test'
import assert from 'node:assert/strict'

import { releaseProjection } from '../src/host/release.js'
import { registerReleaseProjection } from '../src/host/projection.js'

// session-store validates message projections by object identity: a live
// session's surface remembers the exact definition it used and refuses further
// reads once that object leaves the registered list. A plugin reload (config
// save, upgrade) re-evaluates the host module, so these pin that the registered
// object survives and that it is owned by the root fiber, not the plugin's.

test('the release projection keeps one object identity across module reloads', async () => {
  const reloaded = await import('../src/host/release.js?reload=1')
  assert.equal(reloaded.releaseProjection, releaseProjection)
  assert.equal(reloaded.releaseProjection.type, releaseProjection.type)
  // The implementation follows the newest module evaluation.
  assert.equal(globalThis[Symbol.for('dsh-taskline.releaseProjectionImpl')], reloaded.projectRelease)
  const empty = releaseProjection.project({}, { nodes: [], events: [], baseSeq: 0, messages: new Map() })
  assert.equal(empty instanceof Map, true)
  assert.equal(empty.size, 0)
})

test('project calls the latest implementation, not the one frozen into the first load', async () => {
  const key = Symbol.for('dsh-taskline.releaseProjectionImpl')
  const saved = globalThis[key]
  let called = 0
  try {
    globalThis[key] = () => { called++; return new Map() }
    releaseProjection.project({}, {})
    assert.equal(called, 1)
  } finally {
    globalThis[key] = saved
  }
})

function fakeSessions() {
  const calls = []
  return {
    calls,
    messageProjections: [],
    registerMessageProjection(projection) {
      calls.push(projection)
      this.messageProjections.push(projection)
      return () => { }
    },
  }
}

test('the projection registers once on the root context, not on the plugin scope', () => {
  const rootSessions = fakeSessions()
  const childSessions = fakeSessions()
  const root = { sessions: rootSessions }
  const ctx = {
    [Symbol.for('cordis.root')]: root,
    sessions: childSessions,
    get: () => childSessions,
  }
  assert.equal(registerReleaseProjection(ctx, releaseProjection), true)
  // A second call after a reload finds the same object already registered.
  assert.equal(registerReleaseProjection(ctx, releaseProjection), true)
  assert.deepEqual(rootSessions.calls, [releaseProjection])
  assert.deepEqual(childSessions.calls, [])
})

test('without a root context the calling scope is used; without sessions it is a no-op', () => {
  const sessions = fakeSessions()
  // A plain object with `sessions` resolves it without the root symbol.
  assert.equal(registerReleaseProjection({ sessions }, releaseProjection), true)
  assert.deepEqual(sessions.calls, [releaseProjection])
  // `get('sessions')` is the fallback when the context has no `sessions` property.
  const viaGet = fakeSessions()
  assert.equal(registerReleaseProjection({ get: (name) => (name === 'sessions' ? viaGet : undefined) }, releaseProjection), true)
  assert.deepEqual(viaGet.calls, [releaseProjection])
  assert.equal(registerReleaseProjection({}, releaseProjection), false)
})

test('a store that already registers this type without exposing messageProjections is accepted', () => {
  const sessions = {
    registerMessageProjection() {
      throw new Error('session message projection "plugin:taskline/release" is already registered')
    },
  }
  assert.equal(registerReleaseProjection({ get: () => sessions }, releaseProjection), true)
})
