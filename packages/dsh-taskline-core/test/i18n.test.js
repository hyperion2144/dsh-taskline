import assert from 'node:assert/strict'
import test from 'node:test'

import { readFileSync } from 'node:fs'

import { dictionaries } from '../src/host/i18n.js'

// The host dictionaries are written by hand, key beside key. Nothing else
// holds them together, so a key missing from one table, a duplicate silently
// winning, or a Chinese string left in the English table all reached the
// tools and nudges silently. The UI dictionaries get the same guards
// (dsh-taskline-ui test/locales.test.js); these are the host's.

const CJK = /[\u4e00-\u9fff]/

/** Every leaf key path of a (possibly nested) dictionary. */
function keyPaths(table, prefix = '') {
  return Object.entries(table).flatMap(([key, value]) => {
    const path = prefix === '' ? key : `${prefix}.${key}`
    return value !== null && typeof value === 'object' ? keyPaths(value, path) : [path]
  })
}

const en = dictionaries.en
const zh = dictionaries.zh

test('every leaf key exists in both dictionaries', () => {
  const enKeys = new Set(keyPaths(en))
  const zhKeys = new Set(keyPaths(zh))
  assert.deepEqual([...zhKeys].filter((key) => !enKeys.has(key)), [], 'keys only in zh')
  assert.deepEqual([...enKeys].filter((key) => !zhKeys.has(key)), [], 'keys only in en')
})

test('no key is declared twice at the same path (a duplicate silently wins)', () => {
  const source = readFileSync(new URL('../src/host/i18n.js', import.meta.url), 'utf8')
  // A literal object keeps only the last value per key, so a duplicate is
  // invisible in the built dictionary: count the declarations in the source,
  // per nested path — different sections may reuse a key name (tools.retire,
  // tasks.retire); only the same path twice is a silent overwrite. Keys with
  // their value on the next line and inline objects are not scanned.
  const zhAt = source.indexOf('const zh = {')
  const tables = [['en', source.slice(0, zhAt)], ['zh', source.slice(zhAt)]]
  for (const [name, text] of tables) {
    const counts = new Map()
    const stack = []
    for (const line of text.split('\n')) {
      const open = line.match(/^\s*(?:'([^']+)'|([A-Za-z_$][\w$]*)):\s*\{\s*$/)
      const close = line.match(/^\s*\},?\s*$/)
      const leaf = line.match(/^\s*(?:'([^']+)'|([A-Za-z_$][\w$]*)):\s/)
      if (open !== null) stack.push(open[1] ?? open[2])
      else if (close !== null) stack.pop()
      else if (leaf !== null) {
        const path = [...stack, leaf[1] ?? leaf[2]].join('.')
        counts.set(path, (counts.get(path) ?? 0) + 1)
      }
    }
    assert.deepEqual([...counts].filter(([, count]) => count > 1).map(([key]) => key), [], `duplicate keys in ${name}`)
  }
})

test('the English dictionary carries no Chinese beyond the quoted marker sentence', () => {
  // tools.compress and tools.compressReleased quote RELEASED_SUMMARY — the
  // Chinese marker sentence a released call keeps in its place — by design.
  const quoted = ['tools.compress', 'tools.compressReleased']
  const chinese = keyPaths(en).filter((path) => {
    if (quoted.includes(path)) return false
    let value = en
    for (const part of path.split('.')) value = value[part]
    return typeof value === 'string' && CJK.test(value)
  })
  assert.deepEqual(chinese, [], 'Chinese in en')
})
