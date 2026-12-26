import test from 'node:test'
import assert from 'node:assert/strict'
import { runAsFiberTask } from '../src/host/fiber-task.js'

const hostWithTasks = () => {
  const registered = []
  const fiber = {
    task(body) {
      registered.push(body)
      return Promise.resolve().then(() => body())
    },
  }
  return { ctx: { fiber }, registered }
}

test('the body runs through fiber.task when the host has it (DSH 0.4.0-alpha.2 and later)', async () => {
  const { ctx, registered } = hostWithTasks()
  assert.equal(await runAsFiberTask(ctx, () => 7), 7)
  assert.equal(registered.length, 1)
})

test('without fiber.task the body runs as before (earlier hosts, plain contexts)', async () => {
  for (const ctx of [undefined, {}, { fiber: {} }, { fiber: { task: 'not a function' } }]) {
    assert.equal(await runAsFiberTask(ctx, () => 7), 7)
  }
})

test("a rejection is the body's own: the caller sees that error unchanged", async () => {
  const error = new Error('summarization truncated at the token cap')
  const body = () => Promise.reject(error)
  await assert.rejects(runAsFiberTask(hostWithTasks().ctx, body), (caught) => caught === error)
  await assert.rejects(runAsFiberTask({}, body), (caught) => caught === error)
})

test('a fiber that is not running refuses before the body runs', async () => {
  const refusal = new Error('INACTIVE_EFFECT')
  let ran = 0
  const ctx = { fiber: { task() { throw refusal } } }
  await assert.rejects(runAsFiberTask(ctx, () => { ran += 1 }), (caught) => caught === refusal)
  assert.equal(ran, 0)
})
