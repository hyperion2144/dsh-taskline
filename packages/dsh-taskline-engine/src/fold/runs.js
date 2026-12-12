/**
 * Which units of a batch may share one transaction.
 *
 * A transaction replaces one continuous span of the surface, so a batch is
 * folded as runs of neighbouring units. A unit that does not fold (its section
 * is not smaller than its own text) ends the run it sits in: its text could
 * only end up inside the checkpoint. Small nodes no unit covers lie between
 * units without ending a run — they are replaced with it and recorded as loose.
 */

/**
 * @param batch [{ entry, from, to }] in surface order (`from` ascending; positions)
 * @param keptOf(item) whether the unit enters the fold
 * @param hi last position the batch's span may reach (the protected window's
 *   balanced end); a run reaches it only when no unit after it was left out
 * @returns { runs: [{ items, end }] } — `end` is a position
 */
export function partitionRuns(batch, keptOf, hi) {
  const runs = []
  let current = null
  for (const item of batch) {
    if (!keptOf(item)) {
      if (current !== null) runs.push(current)
      current = null
      continue
    }
    if (current === null) current = { items: [item], end: item.to }
    else {
      current.items.push(item)
      current.end = item.to
    }
  }
  if (current !== null) runs.push(current)
  if (runs.length > 0 && keptOf(batch[batch.length - 1])) runs[runs.length - 1].end = hi
  return { runs }
}
