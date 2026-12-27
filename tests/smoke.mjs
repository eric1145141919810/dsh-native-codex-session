import fs from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {Sessions,defaults,schema} from '../lib/session.js'
import {randomUUID} from 'node:crypto'
const cwd=fs.mkdtempSync(join(process.cwd(),'native-test-'))
const data=new Map()
const table={get:k=>data.get(k),put:async(k,v)=>data.set(k,schema.parse(v))}
const agent={session:{seq:10}}
const ctx={agents:{get:()=>agent},workingDirectory:{get:()=>cwd},sandboxPolicy:{resolve:()=>({mode:process.env.DSH_SMOKE_MODE??'workspace-write'})},approval:{request:async()=>'rejected'}}
let service=new Sessions(ctx,table,{...defaults,turnTimeoutMs:120000,autoFallbackOnQuotaError:false})
const messages=[]
const add=(role,text,provider='workbuddy')=>messages.push({role,id:randomUUID(),source:role==='user'?{kind:'user'}:{kind:'model',provider},content:[{type:'text',text}]})
const id=randomUUID(),model='gpt-6.3-astra'
async function send(text,abort=false){
 add('user',text)
 agent.session.seq+=10
 const control=new AbortController()
 let answer='',finish
 for await(const c of service.stream({sessionId:id,provider:'native-codex',model,messages,reasoningEffort:'low',signal:control.signal})){
  if(c.type==='text-delta'){answer+=c.text;if(abort&&answer.includes('commandExecution'))control.abort()}
  if(c.type==='finish')finish=c.reason
 }
 console.log(finish,answer.slice(-350))
 assert.equal(finish.kind,abort?'aborted':'stop')
 add('assistant',answer,'native-codex')
 return answer
}
try{
 add('user','I need the color code.')
 add('assistant','The color code is SKY42.')
 const a=await send('Integration test. In the current empty test directory only, use the shell to write the color code from the conversation to check.txt and read it back. Reply only the color code. No other actions.')
 assert.match(a,/commandExecution|fileChange/)
 assert.equal(fs.readFileSync(join(cwd,'check.txt'),'utf8').trim(),'SKY42')
 const old=[...data.values()][0].nativeCodexThreadId
 service.close()
 service=new Sessions(ctx,table,{...defaults,turnTimeoutMs:120000,autoFallbackOnQuotaError:false})
 add('user','What is the second code?');add('assistant','The second code is JADE17.')
 const b=await send('Reply with the first and second codes in order from our conversation. No tools.')
 assert.match(b,/SKY42.*JADE17/s)
 assert.equal([...data.values()][0].nativeCodexThreadId,old)
 console.log('RESUME + HANDOFF OK')
 await send('Run only Start-Sleep -Seconds 10 in PowerShell, then respond DONE.',true)
 await new Promise(r=>setTimeout(r,3500))
 const last=await send('Reply exactly RECOVERED. No tools.')
 assert.match(last,/RECOVERED/)
 assert.equal([...data.values()][0].nativeCodexThreadId,old)
 console.log('INTERRUPT + RECOVER OK')
}finally{service.close()}
