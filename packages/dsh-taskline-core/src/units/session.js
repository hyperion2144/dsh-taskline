/**
 * Session-level view of the unit plan: wires the pure planner to a DSH session.
 */
import { eventAt, positionOf, surfaceSeqs, turnLayout } from '../attribution/anchors.js'
import { planUnits } from './plan.js'
import { retainUnits } from './retain.js'
import { surfaceText } from '../recall/select.js'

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
    const input = plannerInput(options)
    const plan = planUnits(input)
    // The first protected node as a surface seq: a batch folds up to here.
    return {
        ...plan,
        protectedSeq: plan.protectedFrom < input.nodes.length ? input.nodes[plan.protectedFrom] : undefined,
        nodes: input.nodes,
    }
}

/**
 * The forced fold's plan (units/retain.js) for a session right now.
 *
 * @param options as `sessionPlan`, plus:
 * @param options.level 'share' (only the retain window stays) | 'recent' (only the
 *   last positions stay)
 * @param options.maxUnitTokens FORCED_UNIT_TOKENS
 * @returns retainUnits over the session's plan, with the surface seqs; null when
 *   nothing lies before what stays
 */
export function sessionRetain(options) {
    const input = plannerInput(options)
    const plan = planUnits(input)
    const { nodes } = input
    const { level, isBalancedBefore, isBalancedAfter } = options
    const span = retainUnits({
        nodes,
        tokens: plan.tokens,
        taskAt: plan.taskAt,
            // What the forced fold needs to know about the latest turn's head.
            heads: plan.heads, headGroupFrom: plan.headGroupFrom, headGroupTo: plan.headGroupTo,
        excerptAt: plan.excerptAt,
        titleOf: (taskId) => options.tree.tasks.get(taskId)?.title,
        level,
        contextWindow: options.contextWindow,
        units: [...plan.units, ...plan.refoldGroups],
        limits: options.limits,
            maxUnitTokens: options.maxUnitTokens,
            needTokens: options.needTokens,
            checkpoints: plan.checkpoints,
        ...(isBalancedBefore === undefined ? {} : { isBalancedBefore: (position) => isBalancedBefore(nodes[position]) }),
        ...(isBalancedAfter === undefined ? {} : { isBalancedAfter: (seq) => isBalancedAfter(seq) }),
    })
    return span === null ? null : { ...span, nodes, fromSeq: nodes[span.from], toSeq: nodes[span.to] }
}

/** The pure planner's inputs, wired to the session. */
function plannerInput(options) {
    const { session, tree, tokenNodes, settings, isBalancedBefore, isBalancedAfter, limits, contextWindow } = options
    // Char measure for the unit ceiling (ADR 0021): the provider counts text, the
    // plan prices nodes; the foldable list must state the real size.
    const charsOf = (fromSeq, toSeq) => {
        try {
            return surfaceText(session, fromSeq, toSeq).length
        } catch {
            return 0
        }
    }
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
    return {
        tree,
        nodes,
        tokensOf: (seq) => tokensBySeq.get(seq),
        eventOf,
        positionOf: (seq, edge) => positionOf(session, seq, edge),
        turns,
        openTurn,
        toolNameAt,
            config: { ...settings.fold, maxUnitChars: settings.fold?.maxUnitChars },
            compress: settings.compress,
            gapSplits: tree.gapSplits,
        isBalancedBefore: (position) => isBalancedBefore(nodes[position]),
        charsOf,
        ...(isBalancedAfter === undefined ? {} : { isBalancedAfter: (seq) => isBalancedAfter(seq) }),
        limits,
        contextWindow,
    }
}
