/**
 * CCR — content-cached retrieval (billion-context's `ccr`, enabled by default).
 *
 * A tool result at or above `minToolTokens` is stored once, wherever it sits —
 * arrival-time replacement, no turn or task exemptions: the original stays in
 * the log, and the visible copy is replaced by a deterministic placeholder
 * carrying the tool, the size, a head preview and the retrieval pointer. The
 * model pulls the original back with recall / taskline_retrieve under the
 * placeholder's `ccr-<seq>` id. Replace-once: the caller passes every seq
 * already stored or pruned, so the visible bytes never change twice
 * (prefix-cache stable). Results that are not pure text (images, files) are
 * left whole: recall serves text.
 */
import { fill, texts } from 'dsh-taskline-core/i18n'

/**
 * The title a placeholder shows: the command (or path, pattern, url) the tool
 * call carried, first line only, cut to `maxChars` — billion-context's
 * `buildStoredPlaceholder` prefers the extracted command and falls back to the
 * head preview when the call has none (kernel/src/ccr.ts, #352).
 * @param args the call's arguments, already parsed, when known
 * @param head the result's own opening text, the fallback
 * @param maxChars the preview budget
 */
export function toolTitle(args, head, maxChars) {
    const pick = args !== null && typeof args === 'object'
        ? args.command ?? args.file_path ?? args.path ?? args.pattern ?? args.url ?? args.query
        : undefined
    const chosen = typeof pick === 'string' && pick.trim().length > 0 ? pick.trim() : String(head ?? '').trim()
    return chosen.split('\n')[0].trim().slice(0, maxChars)
}

export function storeToolResults(input) {
    const { session, meter, nodes, priceOf, toolOf, argsOf, minTokens = 4000, excludeTools = new Set(), storedSeqs = new Set(), maxHeadChars = 96, record, headOf } = input
    const stored = []
    // Newest first: the newest results are the ones the next requests re-bill.
    for (let position = nodes.length - 1; position >= 1; position -= 1) {
        const seq = nodes[position]
        if (storedSeqs.has(seq)) continue
        const event = session.eventAt(seq)
        if (event?.type !== 'tool/result') continue
        const message = event.data?.message
        if (message === null || message === undefined || !Array.isArray(message.content)) continue
        // Not pure text: an image or a file rides in the content and recall cannot serve it.
        if (!message.content.every((block) => block?.type === 'text')) continue
        const tool = typeof toolOf === 'function' ? toolOf(seq) : null
        if (tool !== null && excludeTools.has(tool)) continue
        const tokens = typeof priceOf === 'function' ? priceOf(seq) : 0
        if (tokens < minTokens) continue
        const head = typeof headOf === 'function' ? String(headOf(seq, maxHeadChars) ?? '') : ''
        const args = typeof argsOf === 'function' ? argsOf(seq) : undefined
        const title = toolTitle(args, head, maxHeadChars)
        const placeholder = { type: 'text', text: fill(texts().tools.ccrPlaceholder, { seq, tool: tool ?? 'tool', tokens, title }) }
        session.append('compaction/prune', {
            shadowedRange: { start: seq, end: seq },
            shadowedSeqs: [seq],
            shadowedTokenCount: meter.estimateMessage(message),
        })
        session.append('tool/result', { ...event.data, message: { ...message, content: [placeholder] } }, {
            surfaceOp: { op: 'replace', startSeq: seq, endSeq: seq },
            sourceEventSeqs: [seq],
        })
        if (typeof record === 'function') record(session, { op: 'ccr', atSeq: session.seq, seq, ...(tool === null ? {} : { tool }), chars: placeholder.text.length })
        stored.push({ seq, tool, tokens })
    }
    return stored.reverse()
}
