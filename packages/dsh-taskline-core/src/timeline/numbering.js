/**
 * Taskline ids for Timeline tasks.
 *
 * Timeline ids are model-chosen strings, taskline's are positional: roots are
 * numbered by first appearance (`t-1`, `t-2`, ...) starting after the highest
 * root number the session's own records already use, children extend their
 * parent's id with their order of appearance under that parent (`t-1.1`). An
 * id, once assigned, stays with its task even when the model moves it under a
 * different parent later — fold records reference it.
 *
 * A task whose parent is missing from the derivation (a broken snapshot) is
 * numbered as a root: it still needs a span and a unit.
 */

/**
 * @param derived Map<timelineId, derived> in first-appearance order (deriveLifecycles)
 * @param baseRoot the highest root number already in use by taskline's own records
 * @returns Map<timelineId, tasklineId>
 */
export function assignNumbers(derived, { baseRoot = 0 } = {}) {
  const numbers = new Map()
  const childCounts = new Map()
  const nextRoot = () => {
    baseRoot += 1
    return `t-${baseRoot}`
  }
  for (const id of derived.keys()) {
    if (numbers.has(id)) continue
    // The parent chain of one unnumbered task, deepest first after the walk.
    const chain = []
    let current = id
    const seen = new Set()
    while (typeof current === 'string' && derived.has(current) && !numbers.has(current) && !seen.has(current)) {
      seen.add(current)
      chain.push(current)
      current = derived.get(current)?.info.parent ?? null
    }
    for (let index = chain.length - 1; index >= 0; index -= 1) {
      const entryId = chain[index]
      const parent = derived.get(entryId)?.info.parent ?? null
      if (typeof parent === 'string' && numbers.has(parent)) {
        const ordinal = (childCounts.get(parent) ?? 0) + 1
        childCounts.set(parent, ordinal)
        numbers.set(entryId, `${numbers.get(parent)}.${ordinal}`)
      } else {
        numbers.set(entryId, nextRoot())
      }
    }
  }
  return numbers
}
