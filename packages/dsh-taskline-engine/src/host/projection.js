/**
 * Registration of taskline's release projection with the sessions store.
 *
 * session-store keeps the exact projection objects a live session surface
 * used and refuses further reads once one of them leaves the registered list
 * (`_assertProjections`). Registering from this plugin's own fiber therefore
 * breaks every open session on the next hot reload or upgrade: the old
 * definition is removed and a new one pushed. The definition is one object
 * per process (host/release.js) and is registered on the application's root
 * fiber here, so a plugin reload neither removes nor replaces it.
 */

const ROOT = Symbol.for('cordis.root')

/**
 * Register the release projection once per process, owned by the root fiber.
 * Falls back to the calling context when the root context is not reachable
 * (tests, non-host runners).
 * @param ctx plugin context (`sessions` is resolved through the root when present)
 * @param projection the process-wide definition from host/release.js
 * @returns whether the definition is registered
 */
export function registerReleaseProjection(ctx, projection) {
  try {
    const root = ctx?.[ROOT] ?? ctx
    const sessions = root?.sessions ?? ctx?.get?.('sessions')
    if (sessions === null || sessions === undefined || typeof sessions.registerMessageProjection !== 'function') return false
    // Re-reading after a hot reload: the same process-wide object is already
    // registered on the root fiber; registering it again would report a
    // duplicate type.
    const registered = sessions.messageProjections
    if (Array.isArray(registered) && registered.includes(projection)) return true
    sessions.registerMessageProjection(projection)
    return true
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    // A host without the `messageProjections` getter (or a registration
    // already present under this type) is not an error: the definition is there.
    if (/already registered/.test(message)) return true
    console.warn('[taskline] release projection not registered:', message)
    return false
  }
}
