/**
 * Prune: large tool results of ended turns are cut in place, before anything
 * is summarized (ADR 0009, ADR 0010).
 *
 * This is the stock engine's own prune — the same two events, the same marker
 * — and it costs no summary call. A file read of 13k tokens is worth about as
 * much to the model as its head and tail once its turn is over and the next
 * one is under way: the middle is one `recall` away, as the hint inside the
 * result says. What is never cut below the hard line: the open turn, the last
 * closed turn (the work the model may be continuing), and every result of a
 * task that is still open — an open task's old turns are the model's to fold
 * (its summaries keep what matters), and the hard line is the backstop. Past
 * the hard line the pruner runs over the whole surface, as the stock engine
 * does (engine.js).
 *
 * The original stays in the log, so the prune is a taskline record too: the
 * fold page lists it under the task that owns the result, and `recall` returns
 * it as `pruned-<seq>`.
 */
import { TOOL_RESULT_MIN_TOKENS } from 'dsh-taskline-core/units'
import { fill, texts } from 'dsh-taskline-core/i18n'

/**
 * @param input.session DSH session
 * @param input.pruner the host's `toolResultPruner` service (its content rule and budgets)
 * @param input.meter the token meter (the shadow-price event)
 * @param input.nodes surface seqs in order
 * @param input.turns turn number per position
 * @param input.openTurn the open turn's number, or null
 * @param input.protectedFrom first position the fold plan protects (units/plan.js); 0 when unknown
 * @param input.taskAt the task covering each position, or null
 * @param input.isOpenOf(taskId) whether a task is still open (its results stay whole)
 * @param input.priceOf(seq) the node's price by the token meter
 * @param input.toolOf(seq) the tool a result answers, or null
 * @param input.minTokens results below this price are left whole
 * @param input.keepLastTurn false on the hard line's pass: the last closed turn is cut too
 * @param input.record(session, event) how the prune is recorded
 * @returns the pruned results, oldest first: { seq, taskId, tool, before, after }
 */
export function pruneToolResults(input) {
        const { session, pruner, meter, nodes, turns, openTurn, protectedFrom = 0, taskAt, isOpenOf, priceOf, toolOf, minTokens = TOOL_RESULT_MIN_TOKENS, keepLastTurn = true } = input
        const prices = new Map()
        const price = (seq) => {
                if (!prices.has(seq)) prices.set(seq, priceOf(seq))
                return prices.get(seq)
        }
        // The last closed turn is the newest one that is not the open turn: nothing
        // of it is cut, so the model still has whole what it worked on one turn ago.
        let lastClosedTurn = null
        for (let position = nodes.length - 1; position >= 0; position -= 1) {
                const turn = turns[position]
                if (turn === undefined || turn === null) continue
                if (openTurn !== null && openTurn !== undefined && turn === openTurn) continue
                lastClosedTurn = turn
                break
        }
        // Positions before this one are eligible; the zone from it to the end stays whole.
        // No window (0, or the hard line's pass) leaves everything eligible.
        let keepFrom = protectedFrom > 0 ? protectedFrom : Infinity
        if (keepLastTurn && lastClosedTurn !== null) {
                const start = turns.indexOf(lastClosedTurn)
                if (start >= 0) keepFrom = Math.min(keepFrom, start)
        }
        const pruned = []
        // Newest first: a cut re-bills everything behind it, and the latest eligible
        // turn's results sit right before the tail the current turn is writing.
        for (let position = nodes.length - 1; position >= 1; position -= 1) {
                // The protected zone — the fold plan's window, the last closed turn
                // and the open turn behind it — is never cut; only what lies before it.
                if (position >= keepFrom) continue
                const seq = nodes[position]
                const event = session.eventAt(seq)
                if (event?.type !== 'tool/result') continue
                const message = event.data?.message
                if (message === null || message === undefined || !Array.isArray(message.content)) continue
                if (price(seq) < minTokens) continue
                const taskId = taskAt?.[position] ?? null
                // A result of a task still open is the model's to fold, not the engine's to cut.
                if (taskId !== null && typeof isOpenOf === 'function' && isOpenOf(taskId)) continue
                let content
                try {
                        content = pruner.pruneContent(message.content)
                } catch {
                        continue
                }
                if (content === null) continue
                const before = pruner.measureContent(message.content)
                const after = pruner.measureContent(content)
                // The marker says what happened; the hint says the way back.
                const hint = { type: 'text', text: `\n${fill(texts().tools.prunedHint, { seq })}` }
                const prunedMessage = { ...message, content: [...content, hint] }
                session.append('compaction/prune', {
                        shadowedRange: { start: seq, end: seq },
                        shadowedSeqs: [seq],
                        shadowedTokenCount: meter.estimateMessage(message),
                })
                session.append('tool/result', { ...event.data, message: prunedMessage }, {
                        surfaceOp: { op: 'replace', startSeq: seq, endSeq: seq },
                        sourceEventSeqs: [seq],
                })
                const tool = toolOf(seq)
                const record = { op: 'prune', atSeq: session.seq, seq, ...(taskId === null ? {} : { taskId }), ...(tool === null ? {} : { tool }), before, after }
                input.record(session, record)
                pruned.push({ seq, taskId, tool, before, after })
        }
        return pruned.reverse()
}
