/**
 * Absorb — instant distillation of large tool results (billion-context's
 * `absorb`, off by default; CCR has priority: a result the store replaced is
 * already handled and is never absorbed — ID-reference wins).
 *
 * A tool result at or above `minToolTokens` that the CCR pass did not handle
 * gets a forced prompt appended, asking the model to fold it with `compress`
 * right away (the plan's wording: fold that tool-result unit, `tool-<seq>`).
 * The append is one replace of the result itself and is idempotent: a result
 * already carrying the marker is left alone, so the visible bytes never change
 * twice. `contextPct` gates it on usage (0 = always).
 */
import { fill, texts } from 'dsh-taskline-core/i18n'

export const ABSORB_MARKER = '[taskline absorb]'

export function absorbToolResults(input) {
        const { session, meter, nodes, priceOf, toolOf, minTokens = 4000, excludeTools = new Set(), handledSeqs = new Set(), contextPct = 0, usageRatio = 0 } = input
        const prompted = []
        if (contextPct > 0 && usageRatio < contextPct) return prompted
        for (let position = nodes.length - 1; position >= 1; position -= 1) {
                const seq = nodes[position]
                if (handledSeqs.has(seq)) continue
                const event = session.eventAt(seq)
                if (event?.type !== 'tool/result') continue
                const message = event.data?.message
                if (message === null || message === undefined || !Array.isArray(message.content)) continue
                if (!message.content.every((block) => block?.type === 'text')) continue
                const last = message.content.at(-1)
                if (typeof last?.text === 'string' && last.text.includes(ABSORB_MARKER)) continue
                const tool = typeof toolOf === 'function' ? toolOf(seq) : null
                if (tool !== null && excludeTools.has(tool)) continue
                const tokens = typeof priceOf === 'function' ? priceOf(seq) : 0
                if (tokens < minTokens) continue
                const hint = { type: 'text', text: fill(texts().tools.absorbHint, { seq, tool: tool ?? 'tool', tokens }) }
                session.append('compaction/prune', {
                        shadowedRange: { start: seq, end: seq },
                        shadowedSeqs: [seq],
                        shadowedTokenCount: meter.estimateMessage(message),
                })
                session.append('tool/result', { ...event.data, message: { ...message, content: [...message.content, hint] } }, {
                        surfaceOp: { op: 'replace', startSeq: seq, endSeq: seq },
                        sourceEventSeqs: [seq],
                })
                prompted.push({ seq, tool, tokens })
        }
        return prompted.reverse()
}
