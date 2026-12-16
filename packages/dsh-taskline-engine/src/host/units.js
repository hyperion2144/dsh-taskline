/**
 * Fold records as the recall tool needs them: which range a unit id stands for.
 *
 * Pure: no session, no host, so it is testable without the session store.
 */

/** A fold record as recall needs it: its own id and span, or a unit inside a batch by that unit's id and span. */
export function unitOf(records, unitId) {
  for (const record of records) {
    if (record.unitId === unitId) return record
    const inner = (record.units ?? []).find((unit) => unit.id === unitId)
    if (inner !== undefined) {
      // A unit of a batch keeps its own span: its content is there, and the other
      // units' is not. The batch's whole replaced range stays on the record for the
      // caller to widen to when nothing in the unit's own span answers a query.
      return { ...record, unitId: inner.id, kind: inner.kind, title: inner.title ?? record.title, fromSeq: inner.fromSeq, toSeq: inner.toSeq, span: record.span ?? { fromSeq: inner.fromSeq, toSeq: inner.toSeq } }
    }
  }
  return undefined
}

/** A raw fold event as a record (folds a rewind made void are not in the tree). */
export const recordOf = (fold) => ({ unitId: fold.unit.id, kind: fold.unit.kind, title: fold.unit.title ?? '', fromSeq: fold.fromSeq ?? fold.unit.fromSeq, toSeq: fold.toSeq ?? fold.unit.toSeq, units: fold.units ?? [fold.unit], ...(fold.span === undefined ? {} : { span: fold.span }) })
