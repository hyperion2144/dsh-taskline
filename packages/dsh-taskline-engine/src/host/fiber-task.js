/**
 * Mount: run an engine entry point as a task of the plugin's fiber.
 *
 * A fold awaits one or more summary requests. When the plugin is reloaded or
 * disabled while one is in flight, the plugin scope is disposed first and the
 * fold then resumes on it, reading services the scope no longer holds. DSH
 * 0.4.0-alpha.2 syncs Cordis's fiber tasks: a promise registered through
 * `fiber.task()` keeps the fiber's effects and services alive during unloading
 * until it settles, so the fold finishes and commits on a live scope.
 *
 * Earlier hosts have no `fiber.task`; the body runs there as it always did.
 * `fiber.task` refuses when the fiber is not running (`INACTIVE_EFFECT`): the
 * scope is already gone, so the caller is told that instead of being handed a
 * fold that cannot commit.
 *
 * @param ctx the plugin's context
 * @param body the entry point's body
 * @returns the body's result, or its rejection
 */
export async function runAsFiberTask(ctx, body) {
  const task = ctx?.fiber?.task
  return typeof task === 'function' ? task.call(ctx.fiber, body) : body()
}
