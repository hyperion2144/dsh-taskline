/**
 * Process-wide settings channel.
 *
 * The host-side core entry owns the config; the preset-mounted engine lives in
 * another cordis realm and may even hold a second copy of this package, so the
 * resolved settings travel through a `globalThis` slot instead of a service.
 */
import { resolveConfig } from './schema.js'

const SLOT = Symbol.for('dsh-taskline.settings')

/** Publish the resolved settings for every taskline component in this process. */
export function publishSettings(config) {
  const resolved = resolveConfig(config)
  globalThis[SLOT] = resolved
  return resolved
}

/** Read the published settings (defaults when nothing has published yet). */
export function readSettings() {
  return globalThis[SLOT] ?? resolveConfig(undefined)
}
