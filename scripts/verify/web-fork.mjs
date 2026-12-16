/**
 * Real web check: fork a session that has an open task; the child inherits it.
 * Usage: node scripts/verify/web-fork.mjs <web-url-with-token> (then assert-fork.mjs on
 * the child's session log, see scripts/verify/README.md).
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
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--remote-debugging-port=9792', `--user-data-dir=${profile}`, '--no-first-run', url], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let target
for (let i=0;i<150;i++){ try { const p=await (await fetch('http://127.0.0.1:9792/json')).json(); target=p.find(x=>x.type==='page'); if(target) break } catch {} await sleep(150) }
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
const shot=async (name)=>{const cap=await call('Page.captureScreenshot',{format:'png'}); if(cap.result?.data) await writeFile(`/tmp/${name}.png`,Buffer.from(cap.result.data,'base64'))}
const r=await send('只调用 task_tasks 工具一次，参数 patches=[{title:"分叉继承验证"}]，不要关闭它；完成后只回复 done。')
await sleep(2000)
const labels=await ev(`JSON.stringify([...document.querySelectorAll('button,[role=button],[role=menuitem]')].map(b=>b.getAttribute('aria-label')||b.getAttribute('title')||b.textContent.trim()).filter(t=>t&&/分支|fork/i.test(t)))`)
console.log('branch controls:', labels)
const clicked=await ev(`(()=>{const els=[...document.querySelectorAll('button,[role=button]')].filter(b=>/分支/.test((b.getAttribute('aria-label')||'')+(b.getAttribute('title')||''))); const el=els[els.length-1]; if(!el) return null; el.click(); return (el.getAttribute('aria-label')||el.getAttribute('title'))})()`)
console.log('clicked:', clicked); await sleep(1500)
const menu=await ev(`JSON.stringify([...document.querySelectorAll('[role=menuitem],[role=option],button')].map(b=>(b.getAttribute('aria-label')||b.textContent.trim()).slice(0,60)).filter(t=>/分支|会话/.test(t)).slice(0,12))`)
console.log('menu:', menu)
const picked=await ev(`(()=>{const els=[...document.querySelectorAll('[role=menuitem],[role=option],button')].filter(b=>/分支/.test((b.getAttribute('aria-label')||'')+b.textContent) && b !== null); const el=els.find(b=>!/^(分支)$/.test((b.getAttribute('aria-label')||b.textContent).trim()))||els[els.length-1]; if(!el) return null; el.click(); return (el.getAttribute('aria-label')||el.textContent).trim().slice(0,60)})()`)
console.log('picked:', picked); await sleep(5000)
await ev(`(()=>{const b=document.querySelector('.taskline-dock-bar');b?.click();return !!b})()`); await sleep(1500)
await shot('v2-ui-fork')
const body=await ev('document.body.innerText')
console.log(JSON.stringify({ sent:r.sent, head: body.slice(0,500).replace(/\n/g,' / '), inherited: (body.match(/[^\n]*继承[^\n]*/g)||[]).slice(0,3), task: (body.match(/[^\n]*分叉继承验证[^\n]*/g)||[]).slice(0,4), tail: body.slice(-400).replace(/\n/g,' / ') },null,1))
ws.close(); chrome.kill()
