/**
 * Protected window: the newest content that is never folded.
 *
 * Three levels, each a fallback for the previous one being too large:
 *   1. the whole open root task;
 *   2. the current turn;
 *   3. the last `count` positions.
 * The caller passes already-measured token sums so this stays a pure function.
 */

export const PROTECT_LIMITS = Object.freeze({
  /** Floor for the open-task limit; the limit itself scales with the context window. */
  openTaskTokens: 24000,
  /** Share of the context window above which an open task counts as oversized. */
  openTaskWindowShare: 0.05,
  /** A current turn larger than this falls back to count-level protection. */
  turnTokens: 24000,
  /** Positions kept verbatim at the count level. */
  recentCount: 8,
})

/**
 * @param options.length number of surface positions
 * @param options.openRootStart position where the open root task starts, or null
 * @param options.openRootTokens tokens in the open root task span
 * @param options.openTurnStart position where the current turn starts, or null
 * @param options.openTurnTokens tokens in the current turn
 * Node prices on a replayed session are heuristic (roughly half the route price),
 * so the open-task limit is relative to the context window with a floor, not a
 * constant tuned against one tokenizer.
 * @param options.contextWindow model context window (limits the open-task size)
 * @param options.limits overrides for the constants
 * @returns { protectedFrom, level: 'task' | 'turn' | 'count' }
 */
export function protectedWindow(options) {
  const { length, openRootStart, openRootTokens, openTurnStart, openTurnTokens, contextWindow } = options
  const limits = { ...PROTECT_LIMITS, ...options.limits }
  const byCount = Math.max(0, length - limits.recentCount)
  const openTaskLimit = Number.isFinite(contextWindow) && contextWindow > 0
    ? Math.max(limits.openTaskTokens, Math.round(contextWindow * limits.openTaskWindowShare))
    : limits.openTaskTokens * 2
  if (openRootStart !== null && openRootTokens <= openTaskLimit) {
    return { protectedFrom: openRootStart, level: 'task' }
  }
  if (openTurnStart !== null && openTurnTokens <= limits.turnTokens) {
    return { protectedFrom: openTurnStart, level: 'turn' }
  }
  if (openTurnStart !== null && openTurnStart > byCount) {
    return { protectedFrom: openTurnStart, level: 'turn' }
  }
  return { protectedFrom: byCount, level: 'count' }
}
