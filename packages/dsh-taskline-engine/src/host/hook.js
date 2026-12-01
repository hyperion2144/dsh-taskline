/**
 * Mount: rename the preset-embedded compaction engine to taskline's.
 *
 * DSH's official extension point for compaction is "load your engine class as
 * a plugin in place of compaction-basic". The rows live inside each agent
 * preset's `plugins` list, which bundle patches cannot address by id, so the
 * rename happens in cordis's `internal/config` waterfall — the same seam bili's
 * gate uses to disable the stock engine. Preset rows `inject` the latch service
 * so this hook is always registered before their config resolves.
 */

export const STOCK_ENGINE = '@deepseek-ai/dsh-compaction-basic'
export const LATCH_SERVICE = 'tasklineCompactionPolicy'
export const ENGINE_PACKAGE = 'dsh-taskline-engine'

/** Rename every stock engine row, descending into group rows. */
export function renameEngines(rows, engineName = ENGINE_PACKAGE) {
    return rows.map((row) => {
        if (row === null || typeof row !== 'object') return row
        if (row.name === STOCK_ENGINE) return { ...row, name: engineName }
        if (row.group === true && Array.isArray(row.config)) return { ...row, config: renameEngines(row.config, engineName) }
        return row
    })
}

/** Count the rows a rename would touch (diagnostics). */
export function countEngineRows(rows) {
    let count = 0
    for (const row of rows) {
        if (row === null || typeof row !== 'object') continue
        if (row.name === STOCK_ENGINE) count += 1
        else if (row.group === true && Array.isArray(row.config)) count += countEngineRows(row.config)
    }
    return count
}

/** Register the global `internal/config` hook that performs the rename. */
export function installRenameHook(ctx, engineName = ENGINE_PACKAGE) {
    ctx.on('internal/config', function(_raw, next) {
        const resolved = next()
        const config = resolved ?? {}
        if (!Array.isArray(config.plugins)) return resolved
        return { ...config, plugins: renameEngines(config.plugins, engineName) }
    }, { global: true })
}

/** Provide the ordering latch the preset rows inject. Must stay on. */
export function installLatch(ctx) {
    const dispose = ctx.reflect?.provide?.(LATCH_SERVICE, Object.freeze({ owner: 'dsh-taskline' }))
    return typeof dispose === 'function' ? dispose : () => { }
}
