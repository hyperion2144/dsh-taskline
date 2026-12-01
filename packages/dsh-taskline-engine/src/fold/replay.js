/**
 * The leading replay of a summary request.
 *
 * A summary request that carries the conversation's own prefix through the
 * span's end is a prefix of the conversation's last request: the provider reads
 * it from its cache, and the instruction is the only input it bills at the
 * uncached price. The span then has to be found inside that replay. Its end is
 * fixed — the last message before the instruction — and its start is named by
 * the opening of its first message, and its place among the messages that open
 * the same way. With such messages on both sides of it the span goes alone.
 */

/** The text a message opens with: its first text block, else its first tool call. */
export function messageText(message) {
  const content = Array.isArray(message?.content) ? message.content : []
  const text = content.find((block) => block?.type === 'text' && typeof block.text === 'string')
  if (text !== undefined) return text.text
  const call = content.find((block) => block?.type === 'tool-call')
  if (call !== undefined) return `${call.name ?? ''} ${typeof call.arguments === 'string' ? call.arguments : JSON.stringify(call.arguments ?? {})}`
  return typeof message?.content === 'string' ? message.content : ''
}

/**
 * Where the span opens, in words the model can find again in the replay.
 * @param replay every message of the replay, the span last
 * @param start the span's first message, its position in the replay
 * @param limit longest opening, in characters
 * @returns `{ quote, kind }`: the opening of the span's first message, and
 *   which of the messages that open so the span starts at — `only`, `first`,
 *   or `last`. undefined when the span cannot be told apart: its first message
 *   carries no text, or messages open the same way on both sides of it
 */
export function spanOpening(replay, start, limit = 400) {
  const text = messageText(replay[start]).trim()
  if (text === '') return undefined
  const opening = text.slice(0, limit)
  const opens = (message) => messageText(message).trim().startsWith(opening)
  let before = 0
  let after = 0
  for (let index = 0; index < replay.length; index += 1) {
    if (index === start || !opens(replay[index])) continue
    if (index < start) before += 1
    else after += 1
  }
  if (before > 0 && after > 0) return undefined
  return { quote: opening.replace(/\s+/g, ' ').trim(), kind: before === 0 ? (after === 0 ? 'only' : 'first') : 'last' }
}

/**
 * The replay to send in place of the span's own messages.
 * @param input `{ messages, replay?, spanAt? }` from buildSummarizationInput
 * @returns `{ messages, opening }`, or null when the span had better go alone
 */
export function replayedPrefix(input) {
  const replay = input?.replay
  const start = input?.spanAt
  if (!Array.isArray(replay) || !Number.isInteger(start) || start < 0 || start >= replay.length) return null
  const opening = spanOpening(replay, start)
  return opening === undefined ? null : { messages: replay, opening }
}
