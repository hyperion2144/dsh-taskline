/**
 * Session-level view of the unit plan: wires the pure planner to a DSH session.
 */
import { eventAt, positionOf, surfaceSeqs, turnLayout } from '../attribution/anchors.js'
import { planUnits } from './plan.js'

/**
 * @param options.session DSH session
 * @param options.tree folded tree
 * @param options.tokenNodes token-meter nodes ({ seq, tokens })
 * @param options.settings resolved settings (uses the `fold` section)
 * @param options.isBalancedBefore(seq) tool-pair balance check from the host
 * @param options.isBalancedAfter(seq) tool-pair balance check for unit ends
 * @param options.limits protected-window overrides (tests)
 * @param options.contextWindow model context window (scales the open-task limit)
 */
export function sessionPlan(options) {
    const { session, tree, tokenNodes, settings, isBalancedBefore, isBalancedAfter, limits, contextWindow } = options
    const nodes = surfaceSeqs(session)
    const tokensBySeq = new Map((tokenNodes ?? []).map((node) => [node.seq, Math.max(Number(node.tokens) || 0, Number(node.heuristicTokens) || 0)]))
    const { turns, openTurn } = turnLayout(session)
    const eventOf = (seq) => eventAt(session, seq)
    const callNames = new Map()
    for (const event of session.snapshotEvents?.() ?? []) {
        if (event?.type === 'tool/call' && typeof event.data?.callId === 'string') callNames.set(event.data.callId, event.data.name)
    }
    const toolNameAt = (position) => {
        const callId = eventOf(nodes[position])?.data?.message?.toolCallId
        return typeof callId === 'string' ? callNames.get(callId) ?? null : null
    }
    return planUnits({
        tree,
        nodes,
        tokensOf: (seq) => tokensBySeq.get(seq),
        eventOf,
        positionOf: (seq, edge) => positionOf(session, seq, edge),
        turns,
        openTurn,
        toolNameAt,
        config: settings.fold,
        isBalancedBefore: (position) => isBalancedBefore(nodes[position]),
    ...(isBalancedAfter === undefined ? {} : { isBalancedAfter: (seq) => isBalancedAfter(seq) }),
        limits,
        contextWindow,
    })
}
