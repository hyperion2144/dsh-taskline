#!/usr/bin/env bash
# The marathon's sample project: a small zero-dependency Node package with two
# seeded bugs, so the serial coding rounds have real work (add modules, rename
# across files, refactor, fix the bugs) and `node --test` is the pass rate's
# source of truth. Usage: marathon/sample-project.sh <target-dir>
set -euo pipefail
DIR="${1:?usage: sample-project.sh <dir>}"
rm -rf "$DIR"
mkdir -p "$DIR/src" "$DIR/test" "$DIR/bin" "$DIR/data"

cat > "$DIR/package.json" <<'JSON'
{ "name": "marathon-sample", "private": true, "type": "module" }
JSON

cat > "$DIR/src/textcase.js" <<'JS'
export function toKebab(text) {
  return String(text)
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[\s_]+/g, '-')
    .toLowerCase()
}
export function toSnake(text) {
  return toKebab(text).replace(/-/g, '_')
}
export function toCamel(text) {
  return String(text)
    .split(/[\s_-]+/)
    .map((part, index) => (index === 0 ? part.toLowerCase() : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()))
    .join('')
}
JS

cat > "$DIR/test/textcase.test.mjs" <<'JS'
import test from 'node:test'
import assert from 'node:assert/strict'
import { toKebab, toSnake, toCamel } from '../src/textcase.js'

test('kebab from camel and spaces', () => {
  assert.equal(toKebab('helloWorld'), 'hello-world')
  assert.equal(toKebab('hello world'), 'hello-world')
})
test('snake from camel', () => {
  assert.equal(toSnake('helloWorld'), 'hello_world')
})
test('camel from words', () => {
  assert.equal(toCamel('hello world'), 'helloWorld')
  assert.equal(toCamel('hello-world_again'), 'helloWorldAgain')
})
JS

# Seeded bug: parseRange drops the last element (`<` instead of `<=`).
cat > "$DIR/src/parse.js" <<'JS'
export function parseRange(text) {
  const [from, to] = text.split('-').map(Number)
  const out = []
  for (let i = from; i < to; i += 1) out.push(i)
  return out
}
export function parsePair(text) {
  const index = text.indexOf(':')
  return index === -1 ? [text.trim(), ''] : [text.slice(0, index).trim(), text.slice(index + 1).trim()]
}
JS

cat > "$DIR/test/parse.test.mjs" <<'JS'
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseRange, parsePair } from '../src/parse.js'

test('range includes both ends', () => {
  assert.deepEqual(parseRange('2-5'), [2, 3, 4, 5])
})
test('single value range', () => {
  assert.deepEqual(parseRange('7-7'), [7])
})
test('pair splits on the first colon', () => {
  assert.deepEqual(parsePair('a:b:c'), ['a', 'b:c'])
})
JS

cat > "$DIR/src/store.js" <<'JS'
// In-memory key/value store. Serialization lives inline for now.
const rows = new Map()
export function put(key, value) {
  rows.set(key, JSON.parse(JSON.stringify(value)))
}
export function get(key) {
  return rows.has(key) ? JSON.parse(JSON.stringify(rows.get(key))) : undefined
}
export function count() {
  return rows.size
}
export function serialize(value) {
  return JSON.stringify(value)
}
export function deserialize(text) {
  return JSON.parse(text)
}
export function sum(items, field) {
  return items.reduce((total, item) => total + (Number(item?.[field]) || 0), 0)
}
JS

cat > "$DIR/test/store.test.mjs" <<'JS'
import test from 'node:test'
import assert from 'node:assert/strict'
import { put, get, count, sum } from '../src/store.js'

test('put then get returns an equal copy', () => {
  put('a', { n: 1 })
  assert.deepEqual(get('a'), { n: 1 })
  assert.equal(count(), 1)
})
test('sum adds the numeric field', () => {
  assert.equal(sum([{ n: 2 }, { n: 3 }, {}], 'n'), 5)
})
JS

cat > "$DIR/src/math.js" <<'JS'
export function fib(n) {
  if (n < 2) return n
  return fib(n - 1) + fib(n - 2)
}
export function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value))
}
JS

cat > "$DIR/test/math.test.mjs" <<'JS'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fib, clamp } from '../src/math.js'

test('fib follows the sequence', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((n) => fib(n)), [0, 1, 1, 2, 3, 5])
})
test('clamp keeps the value inside', () => {
  assert.equal(clamp(5, 0, 3), 3)
  assert.equal(clamp(-1, 0, 3), 0)
})
JS

# Seeded bug: unknown keys come out as the string "undefined" instead of the
# placeholder staying as it is.
cat > "$DIR/src/template.js" <<'JS'
export function render(text, data) {
  return String(text).replace(/\{\{(\w+)\}\}/g, (match, key) => String(data[key]))
}
JS

cat > "$DIR/test/template.test.mjs" <<'JS'
import test from 'node:test'
import assert from 'node:assert/strict'
import { render } from '../src/template.js'

test('known keys are substituted', () => {
  assert.equal(render('hi {{name}}', { name: 'Ada' }), 'hi Ada')
})
test('several keys in one text', () => {
  assert.equal(render('{{a}}+{{b}}', { a: 1, b: 2 }), '1+2')
})
JS

cat > "$DIR/data/items.json" <<'JSON'
[
  { "name": "clip", "qty": 3 },
  { "name": "bolt", "qty": 7 },
  { "name": "nut", "qty": 11 }
]
JSON

cat > "$DIR/.gitignore" <<'TEXT'
node_modules/
TEXT
echo "sample project at $DIR"
