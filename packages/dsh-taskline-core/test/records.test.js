import assert from 'node:assert/strict'
import test from 'node:test'

import { buildTree, readEvents, setRecordReader } from '../src/records.js'

// The records module reads taskline records off the session log through the
// host's `pluginRecordOf`. Without the host package (every unit test, every
// headless run) that import is undefined, and `readEvents` / `buildTree` failed
// on it — so the one cached tree every host tool shares had no test at all.
// The built-in reader follows the host's rule: an ignorable event whose type
// is a plugin record name.

const record = (seq, op, data, extra = {}) => ({ seq, type: 'plugin:taskline/event', ignorable: true, data: { op, ...data }, ...extra })

/** A session whose log is an array the test appends to; `seq` is the next free number. */
function sessionOf(log, surfaceSeqs) {
  return {
    surface: { nodes: surfaceSeqs },
    get seq() { return log.length },
    eventAt: (seq) => log[seq],
    snapshotEvents: () => [...log],
  }
}
