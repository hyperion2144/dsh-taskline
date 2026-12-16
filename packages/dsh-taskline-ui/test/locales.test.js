import assert from 'node:assert/strict'
import test from 'node:test'

import { readFileSync } from 'node:fs'

import { dictionaries, en, zh } from '../src/client/locales.js'

// The two dictionaries are written by hand, key beside key. Nothing else holds
// them together, so a key pasted into the wrong one, a duplicate, or a Chinese
// string left in the English table all reached the interface silently: the
// English sidebar showed Chinese for one string, and the Chinese one lacked it.

const CJK = /[\u4e00-\u9fff]/

test('every key exists in both dictionaries', () => {
  const enKeys = Object.keys(en)
  const zhKeys = Object.keys(zh)
  assert.deepEqual(zhKeys.filter((key) => !(key in en)), [], 'keys only in zh')
  assert.deepEqual(enKeys.filter((key) => !(key in zh)), [], 'keys only in en')
})

test('no key is declared twice in one dictionary (a duplicate silently wins)', () => {
  for (const [name, source] of [['en', en], ['zh', zh]]) {
    // A literal object keeps only the last value per key, so a duplicate is
    // invisible in the built dictionary: count the declarations in the source.
    const source = readFileSync(new URL('../src/client/locales.js', import.meta.url), 'utf8')
    // The `en` table opens the file; `zh` opens after `export const zh`.
    const zhAt = source.indexOf('export const zh')
    const tables = [['en', source.slice(0, zhAt)], ['zh', source.slice(zhAt)]]
    for (const [name, text] of tables) {
      const counts = new Map()
      for (const match of text.matchAll(/^\s*'([^']+)':\s/gm)) counts.set(match[1], (counts.get(match[1]) ?? 0) + 1)
      assert.deepEqual([...counts].filter(([, count]) => count > 1).map(([key]) => key), [], `duplicate keys in ${name}`)
    }
  }
})

test('the English dictionary carries no Chinese, and the Chinese one no English-only leftovers', () => {
  assert.deepEqual(Object.entries(en).filter(([, value]) => CJK.test(value)).map(([key]) => key), [], 'Chinese in en')
  // A value identical in both tables is fine only when it is a template with no
  // translatable word in it (a seq range). Anything else identical is an
  // untranslated copy: name the allowed ones so a new one has to be looked at.
  const sameInBoth = ['detail.rangeOpen', 'detail.rangeClosed', 'folds.hint']
  const identical = Object.keys(en).filter((key) => en[key] === zh[key])
  assert.deepEqual(identical.sort(), [...sameInBoth].sort(), 'values identical in en and zh')
})

test('the dictionaries are registered as the one taskline locale', () => {
  assert.equal(dictionaries.en, en)
  assert.equal(dictionaries.zh, zh)
})
