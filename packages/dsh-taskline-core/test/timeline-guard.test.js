import assert from 'node:assert/strict'
import test from 'node:test'

import { guardReason, guardViolations, landedStatus } from '../src/host/timeline-guard.js'
import { dictionaries } from '../src/host/i18n.js'

const task = (id, status, parent = null) => ({ id, parent, status, title: id })

test('landedStatus follows Timeline precedence: explicit status, then the done pair, then the old status', () => {
  const before = { id: 'a', status: 'active' }
  assert.equal(landedStatus(before, { id: 'a', status: 'paused' }), 'paused')
  assert.equal(landedStatus(before, { id: 'a', done: [3, 3] }), 'done')
  assert.equal(landedStatus(before, { id: 'a', done: [1, 3] }), 'active')
  assert.equal(landedStatus(before, { id: 'a', done: [0, 3] }), 'pending')
  assert.equal(landedStatus(before, { id: 'a' }), 'active')
  assert.equal(landedStatus(undefined, { id: 'new' }), 'pending')
})

test('R1: two leaves in progress are refused, a handover in one batch is not', () => {
  const tree = [task('a', 'active'), task('b', 'pending'), task('c', 'done')]
  // Starting b while a is still active: refused, both named.
  assert.deepEqual(guardViolations(tree, [{ id: 'b', status: 'active' }]), [
    { rule: 'multiple-active', taskIds: ['a', 'b'] },
  ])
  // Finishing a and starting b in the same batch: the handover the discipline wants.
  assert.deepEqual(guardViolations(tree, [{ id: 'a', status: 'done', note: 'x' }, { id: 'b', status: 'active', note: 'x' }]), [])
  // A batch that does not touch the double-active state still names it.
  assert.deepEqual(guardViolations([task('a', 'active'), task('b', 'active')], [{ id: 'c', status: 'active' }]), [
    { rule: 'multiple-active', taskIds: ['a', 'b', 'c'] },
  ])
  // Finishing one of two stray actives clears the violation.
  assert.deepEqual(guardViolations([task('a', 'active'), task('b', 'active')], [{ id: 'a', status: 'done', note: 'x' }]), [])
})

test('R1 counts leaves only: a group whose status is active is derived, not a violation', () => {
  const tree = [task('root', 'active'), task('leaf', 'active', 'root'), task('child', 'done', 'root')]
  // The active group is its children's derivation; the active leaf under it is real.
  assert.deepEqual(guardViolations(tree, [{ id: 'other', status: 'active' }]), [
    { rule: 'multiple-active', taskIds: ['leaf', 'other'] },
  ])
})

test('R2: a task that never started cannot be checked off, retirement is exempt', () => {
  const tree = [task('p', 'pending'), task('a', 'active')]
  assert.deepEqual(guardViolations(tree, [{ id: 'p', status: 'done', note: 'x' }]), [
    { rule: 'unstarted-done', taskIds: ['p'] },
  ])
  // A done pair without a status lands on done just the same.
  assert.deepEqual(guardViolations(tree, [{ id: 'p', done: [2, 2], note: 'x' }]), [
    { rule: 'unstarted-done', taskIds: ['p'] },
  ])
  // Dropping the plan straight from pending is legitimate.
  assert.deepEqual(guardViolations(tree, [{ id: 'p', status: 'retired', note: 'drop' }]), [])
  // An active task may be finished.
  assert.deepEqual(guardViolations(tree, [{ id: 'a', status: 'done', note: 'x' }]), [])
})

test('R3: a new task cannot be born finished, born active or pending passes', () => {
  assert.deepEqual(guardViolations([], [{ id: 'n', title: 'x', status: 'done' }]), [
    { rule: 'born-done', taskIds: ['n'] },
  ])
  assert.deepEqual(guardViolations([], [{ id: 'n', title: 'x', done: [4, 4] }]), [
    { rule: 'born-done', taskIds: ['n'] },
  ])
  assert.deepEqual(guardViolations([], [{ id: 'n', title: 'x' }]), [])
  assert.deepEqual(guardViolations([], [{ id: 'n', title: 'x', status: 'active' }]), [])
})

test('guardReason renders each rule with the ids in place, in both languages', () => {
  const violations = [
    { rule: 'multiple-active', taskIds: ['a', 'b'] },
    { rule: 'unstarted-done', taskIds: ['c'] },
    { rule: 'born-done', taskIds: ['d'] },
  ]
  for (const t of [dictionaries.en.guard, dictionaries.zh.guard]) {
    const reason = guardReason(violations, t)
    assert.match(reason, /a, b/)
    assert.match(reason, /c/)
    assert.match(reason, /d/)
  }
  assert.notEqual(guardReason(violations, dictionaries.en.guard), guardReason(violations, dictionaries.zh.guard))
})

test('a malformed call degrades to no violations instead of throwing', () => {
  assert.deepEqual(guardViolations(undefined, undefined), [])
  assert.deepEqual(guardViolations(null, [{ id: 'a', status: 'active' }]), [])
  assert.deepEqual(guardViolations([task('a', 'active')], [null, 42, { status: 'active' }]), [])
})
