/**
 * Real web acceptance: soft-threshold nudge followed by a model-written compress.
 * Usage: node scripts/verify/web-model-fold.mjs <web-url-with-token>.
 */
import { spawn } from 'node:child_process'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const url = process.argv[2]
const prompts = [
  '只调用 task_tasks 工具一次，参数 patches=[{title:"模型折叠验证"}]；然后只调用 read 工具读取 /Users/mutou/vault/projects/dsh-taskline/docs/spec-v0.1.md；完成后只回复 done。',
  '只调用 task_tasks 工具一次，参数 patches=[{id:"t-1", status:"done"}]；完成后只回复 done。',
  '先调用 task_read 查看可折叠单元，然后调用 compress 工具折叠单元 t-1，summary 由你撰写（首行写单元标题，三段式：用户要求 / 做了什么 / 结论与未完事项，至少 80 字）；完成后只回复 done。',
]
const profile = await mkdtemp(join(tmpdir(), 'flow3-chrome-'))
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--remote-debugging-port=9798', `--user-data-dir=${profile}`, '--no-first-run', url], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let target
for (let i=0;i<150;i++){ try { const p=await (await fetch('http://127.0.0.1:9798/json')).json(); target=p.find(x=>x.type==='page'); if(target) break } catch {} await sleep(150) }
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
    await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='拒绝'); b?.click(); return !!b})()`)
    const body=await ev('document.body.innerText')
    const streaming=body.includes('深度求索中')||body.includes('正在准备')||body.includes('停止')
    const disabled=await ev(`document.querySelector('button[aria-label="发送消息"]')?.disabled ?? true`)
    if(!streaming && !disabled) idle+=1; else idle=0
    if(idle>=3) break
  }
  return {sent:true}
}
const out=[]
for(let i=0;i<prompts.length;i++){
  const r=await send(prompts[i]); const shot=`/tmp/v2m-${i+1}.png`; const cap=await call('Page.captureScreenshot',{format:'png'}); if(cap.result?.data) await writeFile(shot,Buffer.from(cap.result.data,'base64'))
  out.push({i:i+1,...r,shot,tail:(await ev('document.body.innerText')).slice(-300)}); if(!r.sent) break
}
console.log(JSON.stringify({out,errors},null,1))
ws.close(); chrome.kill()
