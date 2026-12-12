/**
 * Real web acceptance for the sidebar's pause and continue (ADR 0011): a task runs
 * several read steps; pause is clicked while it runs — the agent must apply it after
 * its current step and end the turn; continue is clicked while idle — the agent
 * must activate the task and go on. Usage: node scripts/verify/web-control.mjs <web-url-with-token>.
 * Then: node scripts/verify/assert-control.mjs <session.v4.jsonl.zstd>
 */
import { spawn } from 'node:child_process'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const url = process.argv[2]
const prompts = [
  '只调用 task_tasks 工具一次，参数 patches=[{title:"验证折叠"}]；然后只调用 read 工具读取 /Users/mutou/vault/projects/dsh-taskline/docs/spec-v0.1.md；完成后只回复 done。',
  '只调用 task_tasks 工具一次，参数 patches=[{id:"t-1", status:"done"}]；不要做其他操作。完成后只回复 done。',
  '/compact',
  '只调用 recall 工具一次，参数 {unitId:"t-1", query:"任务"}；不要做其他操作。完成后只回复 done。',
]
const profile = await mkdtemp(join(tmpdir(), 'flow3-chrome-'))
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--remote-debugging-port=9760', `--user-data-dir=${profile}`, '--no-first-run', url], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let target
for (let i=0;i<150;i++){ try { const p=await (await fetch('http://127.0.0.1:9760/json')).json(); target=p.find(x=>x.type==='page'); if(target) break } catch {} await sleep(150) }
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res,rej)=>{ws.addEventListener('open',res,{once:true});ws.addEventListener('error',rej,{once:true})})
let id=0; const pend=new Map(); const errors=[]
ws.addEventListener('message',(m)=>{const p=JSON.parse(m.data); if(p.id!==undefined){pend.get(p.id)?.(p);pend.delete(p.id)} else if(p.method==='Runtime.exceptionThrown'){errors.push(p.params.exceptionDetails.text)} else if(p.method==='Runtime.consoleAPICalled'&&p.params.type==='error'){errors.push(p.params.args.map(a=>a.value??a.description??'').join(' '))}})
const call=(m,p={})=>new Promise(res=>{const i=++id;pend.set(i,res);ws.send(JSON.stringify({id:i,method:m,params:p}))})
await call('Runtime.enable'); await call('Page.enable'); await sleep(3500)
const ev=async(e)=>(await call('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true})).result?.result?.value
await ev(`(()=>{const el=[...document.querySelectorAll('button,div,span')].find(e=>e.children.length===0 && e.textContent.trim()==='继续'); el?.click(); return !!el})()`)
await sleep(1000)
async function send(text){
  const rect=await ev(`(()=>{const e=document.querySelector('[contenteditable="true"]'); if(!e) return null; e.scrollIntoView({block:'center'}); const r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}})()`)
  if(!rect) return {sent:false,reason:'no-editable'}
  await call('Input.dispatchMouseEvent',{type:'mousePressed',x:rect.x,y:rect.y,button:'left',clickCount:1})
  await call('Input.dispatchMouseEvent',{type:'mouseReleased',x:rect.x,y:rect.y,button:'left',clickCount:1})
  await sleep(300)
  for(const ch of text){ await call('Input.dispatchKeyEvent',{type:'keyDown',key:ch,text:ch,unmodifiedText:ch}); await call('Input.dispatchKeyEvent',{type:'keyUp',key:ch}) }
  await sleep(500)
  const disabled=await ev(`document.querySelector('button[aria-label="发送消息"]')?.disabled ?? true`)
  if(disabled) return {sent:false,reason:'disabled'}
  await ev(`document.querySelector('button[aria-label="发送消息"]').click()`)
  const start=Date.now(); let idle=0
  while(Date.now()-start<120000){
    await sleep(4000)
    const body=await ev('document.body.innerText')
    const streaming=body.includes('深度求索中')||body.includes('正在准备')||body.includes('停止')
    const disabled=await ev(`document.querySelector('button[aria-label="发送消息"]')?.disabled ?? true`)
    if(!streaming && !disabled) idle+=1; else idle=0
    if(idle>=3) break
  }
  return {sent:true}
}

const body=()=>ev('document.body.innerText')
const running=async()=>ev(`(()=>{const b=document.body.innerText; const s=b.includes('深度求索中')||b.includes('正在准备'); const d=document.querySelector('button[aria-label="发送消息"]')?.disabled ?? true; return s || !d})()`)
const waitIdle=async(max=120000)=>{const start=Date.now(); let idle=0; while(Date.now()-start<max){ await sleep(3000); if(!(await running())) idle+=1; else idle=0; if(idle>=2) return true } return false}
const waitRunning=async(max=60000)=>{const start=Date.now(); while(Date.now()-start<max){ if(await running()) return true; await sleep(1000) } return false}
const shot=async(name)=>{const cap=await call('Page.captureScreenshot',{format:'png'}); if(cap.result?.data) await writeFile(`/tmp/v2-control-${name}.png`,Buffer.from(cap.result.data,'base64'))}
const clickText=async(text)=>ev(`(()=>{const el=[...document.querySelectorAll('button,div,span')].find(e=>e.children.length===0 && e.textContent.trim()===${JSON.stringify(text)}); el?.click(); return !!el})()`)
const steps=[]
// A task that takes several steps, so the pause lands while it runs.
const first=`用 task_tasks 建一个任务，patches=[{title:"长任务"}]，然后分 12 步依次用 read 读取这 12 个文件（每一步只调用一次 read、只读一个文件，不要在同一条消息里调用多个工具）：${["README","GLOSSARY","docs/spec-v0.1","docs/spec-v0.2","docs/adr/0001-take-over-compaction-by-replacing-the-preset-engine","docs/adr/0002-attribution-tasks-and-gaps","docs/adr/0003-recall-appends-never-restores","docs/adr/0004-planned-tasks-start-on-activation","docs/adr/0005-event-validity-follows-the-surface","docs/adr/0006-engine-summaries-follow-the-taskline-spec","docs/adr/0007-fold-in-as-few-replacements-as-possible","docs/adr/0009-past-the-hard-line-everything-folds"].map((f)=>`/Users/mutou/vault/projects/dsh-taskline/.agents/worktrees/taskline-v0.2-redesign/${f}.md`).join('、')}；全部读完后把任务设为 done，然后只回复 done。`
// Send without waiting for the turn to end: the pause must land while it runs.
{
  const rect=await ev(`(()=>{const e=document.querySelector('[contenteditable="true"]'); if(!e) return null; e.scrollIntoView({block:'center'}); const r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}})()`)
  await call('Input.dispatchMouseEvent',{type:'mousePressed',x:rect.x,y:rect.y,button:'left',clickCount:1})
  await call('Input.dispatchMouseEvent',{type:'mouseReleased',x:rect.x,y:rect.y,button:'left',clickCount:1})
  await sleep(300)
  await ev(`(()=>{const e=document.querySelector('[contenteditable="true"]'); e.focus(); document.execCommand('insertText',false,${JSON.stringify(first)}); return true})()`)
  await sleep(500)
  steps.push({step:'send',sent:await ev(`(()=>{const b=document.querySelector('button[aria-label="发送消息"]'); if(!b||b.disabled) return false; b.click(); return true})()`)})
}
await waitRunning()
// Let the first read land, then open the tree and pause from the sidebar while it
// runs: the steering is consumed at the next step boundary, with reads left to do.
await sleep(6000)
await ev(`document.querySelector('.taskline-dock-bar')?.click()`)
await sleep(1500)
steps.push({step:'open-task',opened:await ev(`(()=>{const el=document.querySelector('.taskline-task-title[data-task-id="t-1"]'); el?.click(); return !!el})()`)})
await sleep(1200)
steps.push({step:'pause-clicked',clicked:await ev(`(()=>{const el=document.querySelector('[data-action="pause"]'); el?.click(); return !!el})()`)})
await sleep(2500)
steps.push({step:'after-pause-click',hint:(await body()).includes('等待「暂停」确认')|| (await body()).includes('Waiting for "Pause" to be confirmed')})
await shot('pause-pending')
steps.push({step:'idle-after-pause',idle:await waitIdle(180000)})
await shot('pause-applied')
steps.push({step:'paused-shown',shown:(await body()).includes('已暂停')||(await body()).includes('paused')||(await body()).includes('Paused')})
// Continue while idle: the request opens a turn of its own.
steps.push({step:'resume-clicked',clicked:await ev(`(()=>{const el=document.querySelector('[data-action="resume"]'); el?.click(); return !!el})()`)})
await sleep(2500)
steps.push({step:'after-resume-click',hint:(await body()).includes('等待「继续」确认')||(await body()).includes('Waiting for "Resume" to be confirmed')})
steps.push({step:'idle-after-resume',idle:await waitIdle(420000)})
await shot('resume-applied')
console.log(JSON.stringify({steps,errors,tail:(await body()).slice(-400)},null,1))
ws.close(); chrome.kill()
