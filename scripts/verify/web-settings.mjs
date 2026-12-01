/**
 * Verify the plugin settings page end to end, one control at a time, through the
 * real UI: open the plugin detail page in an isolated DSH instance, change each
 * control, click 保存, and require the page to confirm the save and the profile's
 * cordis.patch.yml to change. Usage:
 *   node scripts/verify/web-settings.mjs <web-url-with-token> <profile-cordis.patch.yml>
 * Exits non-zero when any control fails.
 */
import { spawn } from 'node:child_process'
import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const url = process.argv[2]
const patchPath = process.argv[3]
if (url === undefined || patchPath === undefined) {
  console.error('usage: web-settings.mjs <web-url-with-token> <cordis.patch.yml>')
  process.exit(2)
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const profile = await mkdtemp(join(tmpdir(), 'settings-verify-chrome-'))
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--remote-debugging-port=9770', `--user-data-dir=${profile}`, '--no-first-run', url,
], { stdio: 'ignore' })
let target
for (let i = 0; i < 200; i += 1) {
  try { const pages = await (await fetch('http://127.0.0.1:9770/json')).json(); target = pages.find((page) => page.type === 'page'); if (target) break } catch { /* not up yet */ }
  await sleep(150)
}
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }) })
let id = 0
const pending = new Map()
ws.addEventListener('message', (message) => { const payload = JSON.parse(message.data); if (payload.id !== undefined) { pending.get(payload.id)?.(payload); pending.delete(payload.id) } })
const call = (method, params = {}) => new Promise((resolve) => { const callId = ++id; pending.set(callId, resolve); ws.send(JSON.stringify({ id: callId, method, params })) })
await call('Runtime.enable')
await call('Page.enable')
await sleep(5000)
const evaluate = async (expression) => (await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value

// Navigate: sidebar 插件 → the dsh-taskline card (任务线) → the detail page's config form.
const openSettings = await evaluate(`(() => {
  const entry = [...document.querySelectorAll('button, a, [role="button"]')].find((el) => /插件$/.test((el.textContent || '').trim()) && el.getBoundingClientRect().width > 0)
  if (!entry) return 'no-entry'
  entry.click()
  return 'opened'
})()`)
await sleep(1500)
const openDetail = await evaluate(`(() => {
  const card = [...document.querySelectorAll('button')].find((el) => (el.textContent || '').trim() === '任务线')
  if (!card) return 'no-card'
  card.click()
  return 'opened'
})()`)
await sleep(2500)
const panelReady = await evaluate(`document.querySelectorAll('.taskline-settings').length === 1 && !!document.querySelector('.taskline-settings input')`)
if (!panelReady) {
  console.log('FAIL  settings panel did not render', openSettings, openDetail)
  process.exit(1)
}

// The control list as the page renders it: inputs (number/text) and switches.
const controls = await evaluate(`(() => {
  const rows = []
  for (const wrap of document.querySelectorAll('.taskline-setting')) {
    const label = wrap.querySelector('.taskline-setting-label')?.textContent?.trim() ?? ''
    const input = wrap.querySelector('input')
    rows.push({ kind: 'input', label, type: input?.type ?? 'text', value: input?.value ?? '', min: input?.min ?? '', max: input?.max ?? '', step: input?.step ?? '' })
  }
  for (const wrap of document.querySelectorAll('.taskline-switch-control')) {
    const label = wrap.querySelector('.taskline-setting-label')?.textContent?.trim() ?? ''
    const sw = wrap.querySelector('[role="switch"]')
    rows.push({ kind: 'switch', label, checked: sw?.getAttribute('aria-checked') === 'true' })
  }
  return rows
})()`)

const describe = (row, index) => `${String(index + 1).padStart(2, '0')} ${row.kind === 'switch' ? '[开关]' : row.type === 'number' ? '[数字]' : '[列表]'} ${row.label}`

/** A value different from the current one, inside the control's own range. */
function nextNumber(row) {
  const min = Number(row.min)
  const max = Number(row.max)
  const step = Number(row.step) || 1
  const current = Number(row.value)
  let next = current + step
  if (!(next <= max)) next = current - step
  if (!(next >= min) || next === current) next = current === min ? min + step : min
  const decimals = String(step).includes('.') ? String(step).split('.')[1].length : 0
  return Number(next.toFixed(decimals))
}

async function setValue(index, row) {
  return evaluate(`(() => {
    const wraps = [...document.querySelectorAll('.taskline-setting')]
    const wrap = wraps[${index}]
    const input = wrap?.querySelector('input')
    if (!input) return 'no-input'
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, ${JSON.stringify(String(row.value))})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return input.value
  })()`)
}

async function clickSave() {
  return evaluate(`(() => {
    const button = [...document.querySelectorAll('.taskline-settings button')].find((el) => /保存/.test(el.textContent || ''))
    if (!button) return 'no-save'
    button.click()
    return 'clicked'
  })()`)
}

async function waitStatus() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const status = await evaluate(`(() => { const node = document.querySelector('.taskline-settings [role="status"]'); return node === null ? null : node.textContent.trim() })()`)
    if (typeof status === 'string' && status.length > 0) return status
    await sleep(150)
  }
  return null
}

const readPatch = async () => {
  try { return await readFile(patchPath, 'utf8') } catch { return '' }
}

let failures = 0
const reports = []
let inputIndex = 0
let switchIndex = 0
for (const [index, row] of controls.entries()) {
  const before = await readPatch()
  let target
  if (row.kind === 'input' && row.type === 'number') {
    target = nextNumber(row)
    await setValue(inputIndex, { ...row, value: target })
    inputIndex += 1
  } else if (row.kind === 'input') {
    const current = row.value.trim()
    // A fresh value every run: saving only writes paths whose value changed, so
    // a repeated marker would correctly be skipped and look like a failure.
    const marker = `zzverify${String(Date.now() % 1000)}`
    target = current.length === 0 ? marker : `${current.split(',').filter((part) => !part.trim().startsWith('zzverify')).join(',')}, ${marker}`
    await setValue(inputIndex, { ...row, value: target })
    inputIndex += 1
  } else {
    target = !row.checked
    await evaluate(`(() => {
      const wraps = [...document.querySelectorAll('.taskline-switch-control')]
      const sw = wraps[${switchIndex}]?.querySelector('[role="switch"]')
      if (!sw) return 'no-switch'
      sw.click()
      return sw.getAttribute('aria-checked')
    })()`)
    switchIndex += 1
  }
  await sleep(300)
  await clickSave()
  // The status line keeps its last text between saves, so the write to the
  // profile's patch file is what tells this save apart: poll it.
  let persisted = false
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await sleep(100)
    if (await readPatch() !== before) { persisted = true; break }
  }
  await sleep(200)
  const status = await waitStatus()
  const ok = status !== null && !/拒绝|failed|失败/.test(status) && persisted
  if (!ok) failures += 1
  reports.push({ line: describe(row, index), target: String(target), status: status ?? '(no status)', persisted, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${describe(row, index)}  ${row.kind === 'switch' ? `→ ${target}` : `→ ${target}`}  status="${status ?? 'none'}"  yml=${persisted ? 'written' : 'unchanged'}`)
}

console.log(`\ncontrols: ${controls.length}, passed: ${controls.length - failures}, failed: ${failures}`)
process.exit(failures === 0 ? 0 : 1)
