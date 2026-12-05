/**
 * Capture the v0.2 UI (tool cards, injection rows, task tree badge, fold page) of the
 * latest session. Usage: node scripts/verify/web-shots.mjs <web-url-with-token>.
 */
import { spawn } from 'node:child_process'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const url=process.argv[2]
const profile=await mkdtemp(join(tmpdir(),'v2shots-'))
const chrome=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--remote-debugging-port=9772',`--user-data-dir=${profile}`,'--no-first-run','--window-size=1500,1400',url],{stdio:'ignore'})
const sleep=ms=>new Promise(r=>setTimeout(r,ms)); let target
for(let i=0;i<200;i++){try{const p=await(await fetch('http://127.0.0.1:9772/json')).json();target=p.find(x=>x.type==='page');if(target)break}catch{}await sleep(150)}
const ws=new WebSocket(target.webSocketDebuggerUrl); await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true})})
let id=0; const pend=new Map(); ws.addEventListener('message',m=>{const p=JSON.parse(m.data); if(p.id!==undefined){pend.get(p.id)?.(p);pend.delete(p.id)}})
const call=(m,p={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method:m,params:p}))})
await call('Runtime.enable'); await call('Page.enable'); await sleep(3500)
const ev=async e=>(await call('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true})).result?.result?.value
const shot=async name=>{const cap=await call('Page.captureScreenshot',{format:'png'}); if(cap.result?.data) await writeFile(`/tmp/${name}.png`,Buffer.from(cap.result.data,'base64'))}
await ev(`(()=>{const el=[...document.querySelectorAll('button,div,span')].find(e=>e.children.length===0&&e.textContent.trim()==='继续');el?.click();return !!el})()`); await sleep(600)
await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='打开侧边栏');b?.click();return !!b})()`); await sleep(800)
await ev(`(()=>{const el=[...document.querySelectorAll('div,button,a,span')].find(e=>e.children.length===0&&e.textContent.includes('只调用 task_tasks 工具一'));el?.click();return !!el})()`); await sleep(3000)
await ev(`(()=>{const b=document.querySelector('.taskline-dock-bar');b?.click();return !!b})()`); await sleep(1500)
// expand all steps
const expanded=await ev(`(()=>{const bs=[...document.querySelectorAll('button')].filter(b=>b.textContent.trim().startsWith('已完成，用时'));bs.forEach(b=>b.click());return bs.length})()`); await sleep(900)
// expand the compress tool card and the taskline nudge injection row
const card=await ev(`(()=>{const el=[...document.querySelectorAll('.taskline-tool-name')].find(e=>e.textContent.trim()==='折叠'); const b=el?.closest('button'); b?.click(); return !!b})()`); await sleep(500)
await ev(`(()=>{const els=[...document.querySelectorAll('button[aria-expanded="false"]')].filter(b=>/已调用工具|上下文注入/.test(b.textContent)&&b.textContent.length<60); els.forEach(e=>e.click()); return els.length})()`); await sleep(800)
const nudge=await ev(`(()=>{const rows=[...document.querySelectorAll('button,[data-context-source]')].filter(b=>b.textContent.includes('taskline')); return rows.length})()`); await sleep(500)
const body=await ev('document.body.innerText')
await shot('v2-ui-chat')
// open task tab in right panel
await ev(`(()=>{const b=[...document.querySelectorAll('.taskline-panel button')].find(b=>b.textContent.trim()==='任务');b?.click();return !!b})()`); await sleep(600)
const badge=await ev(`(()=>{const b=document.querySelector('.taskline-panel .taskline-badge'); if(!b) return null; b.click(); return b.textContent.trim()})()`); await sleep(500)
await shot('v2-ui-tree')
const treeText=await ev(`document.querySelector('.taskline-panel')?.innerText ?? ''`)
await ev(`(()=>{const b=[...document.querySelectorAll('.taskline-panel button')].find(b=>b.textContent.trim().startsWith('折叠'));b?.click();return !!b})()`); await sleep(600)
await ev(`(()=>{const b=[...document.querySelectorAll('.taskline-panel button')].find(b=>b.textContent.trim()==='摘要');b?.click();return !!b})()`); await sleep(400)
await shot('v2-ui-folds')
const foldsText=await ev(`document.querySelector('.taskline-panel')?.innerText ?? ''`)
console.log(JSON.stringify({expanded,card,nudge,badge,hasNudgeText:body.includes('Taskline 压缩提示'),hasCardTitle:body.includes('模型折叠验证'),tree:treeText.slice(0,400),folds:foldsText.slice(0,500)},null,1)); ws.close(); chrome.kill()
