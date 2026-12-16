/**
 * One-shot auto-enable of the Timeline bundle (ADR timeline §6.6).
 *
 * taskline's 0.3.0 attribution is derived from Timeline's tree records, so a
 * profile without the bundle runs degraded: gaps only, folding intact. The
 * first start after installation tries once to select the bundle through the
 * same plugin-manager call the UI's enable button uses, then records the
 * attempt in the taskline settings — a user who later turns Timeline off keeps
 * that choice; we never touch the profile again.
 *
 * The call must not run inside the startup configuration merge: the plugin
 * manager drives its reload through the HMR service's exclusive transaction,
 * and a nested transaction rejects. Callers therefore schedule this after
 * `apply` returns (a `setTimeout` callback has left any AsyncLocalStorage
 * transaction context, so the call queues on the HMR queue instead of nesting).
 */

export const TIMELINE_BUNDLE = '@deepseek-ai/dsh-timeline'

/**
 * Whether the Timeline service answers in this process. Absent while the
 * bundle is not selected — or before its layer has loaded — so attribution,
 * the discipline section and the guard all probe through here.
 */
export function timelinePresent(ctx) {
  const timeline = ctx?.get?.('timeline')
  return timeline !== undefined && timeline !== null && typeof timeline.stateOf === 'function'
}

/**
 * The one attempt.
 * @param ctx the host context (`pluginManager`, `settings`)
 * @param deps.attempted whether an attempt was already recorded (settings say so)
 * @param deps.enable(name) select the bundle (defaults to `setBundleEnabled(name, true)`)
 * @param deps.mark() record the attempt in the settings (`tasks.autoEnableTimeline` → false)
 * @param deps.log(level, message) the host logger
 * @returns `'present'` (bundle already selected), `'enabled'` (selected now),
 *   `'failed'` (the selection call threw), `'declined'` (off, and already
 *   attempted before), `'missing'` (the host lists no such bundle), or
 *   `'unavailable'` (no plugin manager: not a profile process).
 */
export async function ensureTimeline(ctx, { attempted = false, enable, mark, log = () => {} } = {}) {
  const pluginManager = ctx?.get?.('pluginManager')
  if (pluginManager === undefined || pluginManager === null) return 'unavailable'
  const enableBundle = enable ?? ((name) => pluginManager.setBundleEnabled(name, true))
  let rows
  try {
    rows = await pluginManager.listBundles()
  } catch (error) {
    log('warn', `[taskline] timeline auto-enable could not list bundles: ${error?.message ?? error}`)
    return 'failed'
  }
  const bundle = (Array.isArray(rows) ? rows : []).find((row) => row?.name === TIMELINE_BUNDLE)
  if (bundle === undefined) {
    // A host build without the optional bundle cannot ever enable it: record the
    // attempt so we stop asking on every start.
    await mark?.()
    log('warn', '[taskline] timeline auto-enable: the Timeline bundle is not available in this host')
    return 'missing'
  }
  if (bundle.enabled === true) {
    // Selected: nothing to do, but the one-shot is spent — if the user later
    // turns Timeline off, that choice stands.
    await mark?.()
    return 'present'
  }
  if (attempted) {
    log('info', '[taskline] timeline is not enabled; attribution runs on gaps only (auto-enable already spent)')
    return 'declined'
  }
  try {
    await enableBundle(TIMELINE_BUNDLE)
  } catch (error) {
    // The call fails when the bundle's own layer failed to start. Degraded mode
    // stands; the attempt is recorded so the profile is not rewritten each start.
    await mark?.()
    log('warn', `[taskline] timeline auto-enable failed: ${error?.message ?? error}`)
    return 'failed'
  }
  await mark?.()
  log('info', '[taskline] timeline bundle enabled; attribution switches over as its layer loads')
  return 'enabled'
}
