import {Sessions,defaults} from '../lib/session.js'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import fs from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const cwd=fs.mkdtempSync(join(tmpdir(),'dsh-custom-'))
const id=randomUUID(),state=new Map(),agent={session:{seq:1}}
const ctx={agents:{get:()=>agent},workingDirectory:{get:()=>cwd},sandboxPolicy:{resolve:()=>({mode:process.env.DSH_SMOKE_MODE??'workspace-write'})},approval:{request:async()=>'rejected'}}
const service=new Sessions(ctx,{get:k=>state.get(k),put:async(k,v)=>state.set(k,v)},{...defaults,
 autoFallbackOnQuotaError:false,userInstructions:'本轮测试代号为 MINT627。只输出代号，不调用任何工具。',
 shell:false,webSearch:false,browser:false,apps:false,viewImage:false,imageGeneration:false,
 approvalMode:'reject',turnTimeoutMs:90000})
try{
 const messages=[{id:randomUUID(),role:'user',source:{kind:'user'},content:[{type:'text',text:'只输出附加指令指定的测试代号。'}]}]
 const chunks=await Array.fromAsync(service.stream({sessionId:id,model:'gpt-6.3-astra',provider:'native-codex',reasoningEffort:'low',messages,signal:new AbortController().signal}))
 const result=chunks.filter(c=>c.type==='text-delta').map(c=>c.text).join('').trim()
 console.log('Finish',chunks.at(-1)?.reason,'matched',result==='MINT627')
 assert.equal(chunks.at(-1)?.reason?.kind,'stop')
 assert.equal(result,'MINT627')
}finally{service.close()}
