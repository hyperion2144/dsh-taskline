/**
 * The DSH pieces the transaction needs, in one object so the transaction stays
 * testable without a host: the compaction contract (lock errors, checkpoint
 * source, tool-pair balance) and the message factory.
 */
import { ManualCompactionError, compactCheckpointSource, toolPairingBalancedAfter, toolPairingBalancedBefore } from '@deepseek-ai/dsh-compaction'
import { createUserMessage, errorChain } from '@deepseek-ai/dsh-llm'

export const dshPlatform = Object.freeze({
  ManualCompactionError,
  compactCheckpointSource,
  // The fold's tier rides the checkpoint's source (plan.js reads it for the
  // distillation masses): tier 1 checkpoints keep the stock shape byte-identical.
  checkpointSource: (compactionId, sourceCommandId, tier) => {
    const source = compactCheckpointSource(compactionId, sourceCommandId)
    return tier !== undefined && tier > 1 ? { ...source, tier } : source
  },
  toolPairingBalancedBefore,
  toolPairingBalancedAfter,
  createUserMessage,
  errorChain,
})
