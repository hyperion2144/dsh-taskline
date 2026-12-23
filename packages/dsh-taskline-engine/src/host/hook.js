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
export const STOCK_PRUNER = '@deepseek-ai/dsh-compaction-tool-result-pruner'

/**
 * Rewrite the preset rows this plugin owns: the stock engine becomes ours, and the
 * stock tool-result pruner is switched off — it prunes at 8 KiB regardless of the
 * task, which is the whole job this plugin does by attribution.
 */
export function renameEngines(rows, engineName = ENGINE_PACKAGE) {
    return rows.map((row) => {
        if (row === null || typeof row !== 'object') return row
        if (row.name === STOCK_ENGINE) return { ...row, name: engineName }
        if (row.name === STOCK_PRUNER) return { ...row, disabled: true }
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
                // 0.2.3 resolved a row's whole config: `{ plugins: [...] }`. DSH 0.3 resolves
                // the agent presets' plugin list as the array itself, so both shapes reach
                // here (the gate saw `keys ["0","1","2"]` for every preset group).
                if (Array.isArray(config)) return renameEngines(config, engineName)
                if (!Array.isArray(config.plugins)) return resolved
                return { ...config, plugins: renameEngines(config.plugins, engineName) }
        }, { global: true })
}

/** Provide the ordering latch the preset rows inject. Must stay on. */
export function installLatch(ctx) {
    const dispose = ctx.reflect?.provide?.(LATCH_SERVICE, Object.freeze({ owner: 'dsh-taskline' }))
    return typeof dispose === 'function' ? dispose : () => { }
}
