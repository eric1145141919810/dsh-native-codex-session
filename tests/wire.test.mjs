import assert from 'node:assert/strict'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {Server} from '../lib/server.js'
import {run,bind} from '../lib/turn.js'
const fixture=fileURLToPath(new URL('./mock-server.mjs',import.meta.url))
for(const [mode,expected] of [['approval','accept'],['quota','usageLimitExceeded'],['invalid','PROTOCOL'],['timeout','TIMEOUT']]){
 test('stdio '+mode,{timeout:7000},async()=>{
  const s=new Server(process.execPath,[fixture,mode])
  try{
   await s.init()
   await s.account()
   const threadId=await bind(s,process.cwd(),'read-only','demo')
   const options={threadId,input:'test',model:'demo',signal:new AbortController().signal,approve:async()=>true,timeout:mode==='timeout'?200:2500}
   const reply=Array.fromAsync(run(s,options))
   if(mode==='approval')assert.equal((await reply).join('').trim(),expected)
   else await assert.rejects(reply,e=>e.code===expected)
  }finally{s.close()}
 })
}
