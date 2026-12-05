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
  toolPairingBalancedBefore,
  toolPairingBalancedAfter,
  createUserMessage,
  errorChain,
})
