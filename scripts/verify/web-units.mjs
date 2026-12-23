/**
 * Real web acceptance for the no-cut design (ADR 0021, reviews #87–#94): one session
 * where the model (1) runs a small task end to end, (2) builds an OVER-CEILING task by
 * reading real files, (3) reads its per-message list with `task_read({unitId})`, and
 * (4) splits it with only end boundaries taken from that list — then a small unit is
 * folded. It also watches the DOM for the tool cards review #92 reported missing and
 * captures renderer exceptions.
 *
 * Usage: node scripts/verify/web-units.mjs <web-url-with-token> [session-log]
 * Prints one JSON report; a missing step or a renderer exception exits non-zero.
 */
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const url = process.argv[2]
const sessionLogArg = process.argv[3] ?? null
const ROOT = '/Users/mutou/vault/projects/dsh-taskline/.agents/worktrees/taskline-v0.2-redesign'
const BIG = ['docs/spec-v0.2.md', 'docs/spec-v0.1.md', 'GLOSSARY.md', 'CHANGELOG.md',
  'docs/adr/0006-engine-summaries-follow-the-taskline-spec.md', 'docs/adr/0005-event-validity-follows-the-surface.md',
  'docs/adr/0002-attribution-tasks-and-gaps.md', 'docs/adr/0003-recall-appends-never-restores.md'].map((f) => `${ROOT}/${f}`)
const SMALL = `${ROOT}/README.md`

// One message: small task end to end; an over-ceiling task; its list; a split whose
// boundaries come from that list; then a model fold of the small task.
const prompt = `按顺序做这六件事，每一步只调用一次工具，不要合并步骤：
1. 调用 task_tasks 一次，参数 patches=[{title:"小任务"}]；然后调用 read 读取 ${SMALL}；再调用 task_tasks 一次，参数 patches=[{id:"t-1", status:"done"}]。
2. 再调用 task_tasks 一次，参数 patches=[{title:"大任务"}]（这会是 t-2）。
3. 然后分 8 步依次调用 read，每一步只读一个文件、只调用一次 read：${BIG.join('、')}。读完后不要关闭这个任务。
4. 调用 task_read 一次，参数 {unitId:"t-2"}；把返回里 steps 的条数和前三个 step 的 seq 原样写进你的回复。
5. 用上一步看到的 seq，调用 task_tasks 一次拆分它，参数 splits=[{id:"t-2", parts:[{title:"前段", toSeq:第一个seq},{title:"中段", toSeq:最后一个seq}]}]——每部分只给结束序号；如果某一部分超限，就再加一段重新拆。把返回原样告诉我。
6. 拆分成功后，调用 compress 一次折叠拆分出的第一个子任务（id 形如 t-2.1），参数 units=[{unitId:"t-2.1", summary:写一份摘要，首行 ## t-2.1，然后 用户要求 / 关键事实 / 结论与决策 / 未完事项 四段，不少于 50 字}]；把返回的 folded 列表告诉我。
最后只回复 done。`

const profile = await mkdtemp(join(tmpdir(), 'v2units-'))
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--remote-debugging-port=9773', `--user-data-dir=${profile}`, '--no-first-run', '--window-size=1500,1400', url], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let target
for (let i = 0; i < 200; i++) { try { const p = await (await fetch('http://127.0.0.1:9773/json')).json(); target = p.find((x) => x.type === 'page'); if (target) break } catch {} await sleep(150) }
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }) })
let id = 0
const pend = new Map()
const renderErrors = []
ws.addEventListener('message', (m) => {
  const p = JSON.parse(m.data)
  if (p.id !== undefined) { pend.get(p.id)?.(p); pend.delete(p.id); return }
  if (p.method === 'Runtime.exceptionThrown') renderErrors.push(p.params.exceptionDetails.text ?? 'exception')
  if (p.method === 'Runtime.consoleAPICalled' && p.params.type === 'error') renderErrors.push(p.params.args.map((a) => a.value ?? a.description ?? '').join(' '))
})
const call = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async (expression) => (await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.result?.value
await call('Runtime.enable'); await call('Page.enable'); await sleep(3500)

const running = async () => ev(`(() => { const b = document.body.innerText; const s = b.includes('深度求索中') || b.includes('正在准备'); const d = document.querySelector('button[aria-label="发送消息"]')?.disabled ?? true; return s || !d })()`)
const waitIdle = async (max = 600000) => { const start = Date.now(); let idle = 0; while (Date.now() - start < max) { await sleep(4000); if (!(await running())) idle += 1; else idle = 0; if (idle >= 3) return true } return false }
const shot = async (name) => { const cap = await call('Page.captureScreenshot', { format: 'png' }); if (cap.result?.data) await writeFile(`/tmp/v2-units-${name}.png`, Buffer.from(cap.result.data, 'base64')) }

// Continue the previous session's own turn if it is still open.
await ev(`(() => { const el = [...document.querySelectorAll('button,div,span')].find((e) => e.children.length === 0 && e.textContent.trim() === '继续'); el?.click(); return !!el })()`)
await sleep(800)

const rect = await ev(`(() => { const e = document.querySelector('[contenteditable="true"]'); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
let sent = false
if (rect !== null) {
  await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 })
  await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 })
  await sleep(300)
  await ev(`(() => { const e = document.querySelector('[contenteditable="true"]'); e.focus(); document.execCommand('insertText', false, ${JSON.stringify(prompt)}); return true })()`)
  await sleep(600)
  sent = await ev(`(() => { const b = document.querySelector('button[aria-label="发送消息"]'); if (!b || b.disabled) return false; b.click(); return true })()`)
}
const idled = sent ? await waitIdle() : false
await sleep(2000)

// What the DOM shows: taskline tool cards and the sidebar tree.
// Expand the collapsed step groups first: the tool cards live inside them, and a
// card that failed to render is the thing review #92 reported.
await ev(`(() => { const bs = [...document.querySelectorAll('button')].filter((b) => /已完成，用时/.test(b.textContent)); bs.forEach((b) => b.click()); return bs.length })()`)
await sleep(900)
const dom = await ev(`(() => {
  const cards = [...document.querySelectorAll('.taskline-tool-update')].map((e) => e.textContent.trim())
  const tasks = [...document.querySelectorAll('[data-task-id]')].map((e) => e.textContent.trim())
  const rows = [...document.querySelectorAll('button')].filter((b) => /已调用工具|上下文注入/.test(b.textContent)).length
  return { cards, tasks, rows }
})()`)
await shot('chat')

// The session log is the ground truth for the tool round trips.
const report = { sent, idled, dom, renderErrors, tool: {} }
// The log argument is a session directory ("newest session under it") or a file;
// the script runs while the session is still open, so it reads the log afterwards.
let sessionLog = null
if (sessionLogArg !== null) {
  const { statSync, readdirSync } = await import('node:fs')
  if (statSync(sessionLogArg).isDirectory()) {
    const candidates = readdirSync(sessionLogArg, { recursive: true })
      .map((entry) => String(entry))
      .filter((entry) => entry.endsWith('session.v4.jsonl.zstd'))
      .map((entry) => join(sessionLogArg, entry))
      .map((path) => ({ path, at: statSync(path).mtimeMs }))
      .sort((left, right) => right.at - left.at)
    sessionLog = candidates[0]?.path ?? null
  } else {
    sessionLog = sessionLogArg
  }
}
if (sessionLog !== null) {
  const { execFileSync } = await import('node:child_process')
  const raw = execFileSync('zstd', ['-dc', sessionLog], { encoding: 'utf8', maxBuffer: 1 << 30 })
  const events = raw.split('\n').filter(Boolean).map((line) => { try { return JSON.parse(line) } catch { return null } }).filter((event) => event !== null)
  const calls = events.filter((event) => event.type === 'tool/call')
  const results = new Map(events.filter((event) => event.type === 'tool/result').map((event) => [event.data?.message?.toolCallId, event.data?.message]))
  const resultOf = (name) => {
    const list = []
    for (const call of calls) {
      if (call.data?.name !== name) continue
      list.push(results.get(call.data?.callId))
    }
    return list
  }
  const parse = (message) => { try { return JSON.parse(Array.isArray(message?.content) ? message.content.map((b) => b.text ?? '').join('') : String(message?.content ?? '')) } catch { return null } }
  const reads = resultOf('read').map(parse).filter(Boolean)
  const readsById = resultOf('task_read').map(parse).filter(Boolean)
  const unitRead = readsById.find((value) => value?.unitId === 't-2') ?? null
  const splits = resultOf('task_tasks').map(parse).filter(Boolean)
  const splitApplied = splits.filter((value) => Array.isArray(value?.applied) && value.applied.some((entry) => String(entry).startsWith('split')))
  const compresses = resultOf('compress').map(parse).filter(Boolean)
  const folds = events.filter((event) => event.type === 'plugin:taskline/event' && event.data?.op === 'fold').map((event) => event.data)
  report.tool = {
    readCalls: resultOf('read').length,
    unitRead: unitRead === null ? null : { found: unitRead.found, oversized: unitRead.oversized, steps: Array.isArray(unitRead.steps) ? unitRead.steps.length : null, firstSeqs: (unitRead.steps ?? []).slice(0, 3).map((step) => step.seq) },
    splitApplied: splitApplied.length,
    splitReason: splits.map((value) => value?.reason ?? value?.error ?? null).filter((value) => typeof value === 'string').slice(-2),
    compressAccepted: compresses.map((value) => (value?.folded ?? []).length).reduce((total, count) => total + count, 0),
    foldRecords: folds.map((fold) => `${fold.unit?.id ?? '?'} by ${fold.by ?? '?'}${fold.tier ? ` t${fold.tier}` : ''}`),
  }
}
await shot('panel')
console.log(JSON.stringify(report, null, 1))
const ok = report.sent && report.idled
  && report.tool.unitRead?.found === true && (report.tool.unitRead?.steps ?? 0) > 3
  && report.tool.splitApplied > 0
  && report.renderErrors.length === 0
  && report.tool.compressAccepted > 0
  && report.tool.foldRecords.length > 0
  && (report.dom.cards.length > 0 || report.dom.rows > 0)
ws.close()
chrome.kill()
process.exit(ok ? 0 : 1)
