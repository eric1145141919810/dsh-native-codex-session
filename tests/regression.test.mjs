import test from 'node:test'
import assert from 'node:assert/strict'
import {clean,Fault} from '../lib/server.js'
import {handoff,defaults,Sessions,streamCut} from '../lib/session.js'
import {run} from '../lib/turn.js'
const user=(id,text)=>({id,role:'user',source:{kind:'user'},content:[{type:'text',text}]})
const answer=(id,text)=>({...user(id,text),role:'assistant',source:{kind:'model',provider:'workbuddy'}})
const config={...defaults,recentTurns:1}
test('recent handoff excludes the preceding answer',()=>{
 const text=handoff([user('a','earlier'),answer('b','STALE'),user('c','new'),answer('d','latest')],'',20,'dir',config)
 assert.doesNotMatch(text,/STALE/)
 assert.match(text,/latest/)
})
test('a long handoff is bounded and keeps real structured rows',()=>{
 const rows=Array.from({length:120},(_,n)=>[user('a'+n,'目标'+n),answer('b'+n,'x'.repeat(1800)+'end'+n)]).flat()
 const text=handoff(rows,'',123,'tmp',{...defaults,syncMode:'full'})
 const data=JSON.parse(text.slice(text.indexOf('\n')+1))
 assert.equal(Array.isArray(data.history),true)
 assert.ok(text.length<=49500)
 assert.match(data.history.at(-1).text,/end119/)
})
test('redact authorization and bearer value together',()=>{
 assert.doesNotMatch(clean('Authorization: Bearer demo.secret123'),/demo.secret/)
})
test('stream boundaries keep bearer and key values masked',()=>{
 const message='前文'.repeat(70)+' Authorization: Bearer demo.secret123 and api_key = demo.secret456 '+ '下文'.repeat(60)
 for(let size=1;size<=message.length;size++){
  let output='',pending=''
  for(let i=0;i<message.length;i+=size){
    pending+=message.slice(i,i+size)
    const cut=streamCut(pending)
    output+=clean(pending.slice(0,cut));pending=pending.slice(cut)
  }
  assert.doesNotMatch(output+clean(pending),/demo\.secret/)
 }
})
function harness(handler){
 const events=[],rows=new Map(),injected=[]
 const ctx={agents:{get:()=>({session:{seq:10},model:{select:r=>events.push(r)}})},workingDirectory:{get:()=>process.cwd()},sandboxPolicy:{resolve:()=>({mode:'read-only'})},
 llm:{isModelInCatalog:async()=>true,async *stream(){events.push('dsh');yield {type:'finish',reason:{kind:'stop'}}}}}
 const cli={init:async()=>{},account:async()=>'demo',close(){},async request(m,p){
   if(m==='thread/inject_items')injected.push(p)
   if(m.startsWith('thread/')&&m!=='thread/inject_items')return {thread:{id:'t'},cwd:p.cwd,sandbox:{type:'readOnly'},approvalPolicy:'on-request',approvalsReviewer:'user'}
   if(m==='turn/start'){
    events.push(p.input[0].text)
    const emit=(method,params)=>cli.event?.(method,{threadId:'t',turnId:'x',...params})
    handler(emit)
    return {turn:{id:'x'}}
   }
 }}
 const service=new Sessions(ctx,{get:k=>rows.get(k),put:async(k,v)=>rows.set(k,v)},defaults,()=>cli)
 const send=(id='a',messages=[user(id,'go')],signal=new AbortController().signal)=>service.stream({sessionId:'s',model:'test',messages,signal})
 return {service,cli,events,send,injected}
}
const delta=(send,text)=>send('item/agentMessage/delta',{itemId:'a',delta:text})
const complete=send=>send('turn/completed',{turn:{id:'x',status:'completed'}})
test('cancel while initializing closes startup and never checks the account',async()=>{
 const t=harness(complete),control=new AbortController()
 let stop,checked=0
 t.cli.account=async()=>{checked++;return 'demo'}
 t.cli.init=()=>new Promise((_,reject)=>{stop=reject;control.abort()})
 t.cli.close=()=>stop?.(new Error('closed'))
 const timer=setTimeout(()=>stop(new Error('stuck')),250)
 try{
  const result=await Array.fromAsync(t.send('a',undefined,control.signal))
  assert.equal(result.at(-1).reason.kind,'aborted')
  assert.equal(result.at(-1).reason.failure.code,'NATIVE_CANCELLED')
  assert.equal(checked,0)
  assert.equal(t.service.servers.size,0)
 }finally{clearTimeout(timer);t.service.close()}
})
test('a failed history injection before turn submission can be retried',async()=>{
 const t=harness(emit=>{delta(emit,'ok');complete(emit)})
 const request=t.cli.request.bind(t.cli)
 let fail=true
 t.cli.request=async(m,p)=>{
  if(m==='thread/inject_items'&&fail){fail=false;throw new Error('inject failed')}
  return request(m,p)
 }
 const messages=[user('u','previous'),answer('r','before'),user('a','new question')]
 try{
  assert.equal((await Array.fromAsync(t.send('a',messages))).at(-1).reason.kind,'error')
  assert.equal((await Array.fromAsync(t.send('a',messages))).at(-1).reason.kind,'stop')
  assert.deepEqual(t.events,['new question'])
  assert.equal(t.injected.length,1)
 }finally{t.service.close()}
})
test('late notifications from a prior turn cannot trigger fallback or leak text',async()=>{
 const t=harness(emit=>{
  emit('item/agentMessage/delta',{turnId:'old',itemId:'stale',delta:'OLD'})
  emit('turn/completed',{turnId:'old',turn:{id:'old',status:'failed',error:{codexErrorInfo:'usageLimitExceeded'}}})
  delta(emit,'fresh');complete(emit)
 })
 try{
  const result=await Array.fromAsync(t.send())
  assert.equal(result.filter(c=>c.type==='text-delta').map(c=>c.text).join('').trim(),'fresh')
  assert.deepEqual(t.events,['go'])
 }finally{t.service.close()}
})
test('partial output or tool use does not permit replay after an error',async()=>{
 const t=harness(emit=>{
  emit('item/started',{item:{type:'commandExecution',id:'tool'}})
  emit('turn/completed',{turn:{id:'x',status:'failed',error:{codexErrorInfo:'usageLimitExceeded'}}})
 })
 try{
  await Array.fromAsync(t.send())
  assert.equal((await Array.fromAsync(t.send())).at(-1).reason.failure.code,'NATIVE_DUPLICATE')
  assert.equal(t.events.length,1)
 }finally{t.service.close()}
})
test('a delayed account lookup obeys the configured timeout before the turn starts',async()=>{
 const t=harness(complete)
 t.service.config={...defaults,turnTimeoutMs:1000}
 let timer
 t.cli.account=()=>new Promise(resolve=>{timer=setTimeout(()=>resolve('demo'),1350)})
 try{
  const result=await Array.fromAsync(t.send())
  assert.equal(result.at(-1).reason.failure?.code,'NATIVE_TIMEOUT')
  assert.equal(t.events.length,0)
  assert.equal(t.service.servers.size,0)
 }finally{clearTimeout(timer);t.service.close()}
})
test('Chinese text without punctuation arrives before completion',async()=>{
 let completed=false
 const t=harness(emit=>{delta(emit,'山河'.repeat(300));setTimeout(()=>{completed=true;complete(emit)},80)})
 try{
  const chunks=[]
  for await(const c of t.send())if(c.type==='text-delta')chunks.push({text:c.text,completed})
  assert.equal(chunks[0].completed,false)
  assert.equal(chunks.map(c=>c.text).join(''),'山河'.repeat(300))
 }finally{t.service.close()}
})
test('resubmission of a non-latest operation does not rerun it',async()=>{
 const t=harness(emit=>{delta(emit,'ok');complete(emit)})
 try{
  for(const id of ['a','b','a'])await Array.fromAsync(t.send(id))
  assert.equal(t.events.length,2)
 }finally{t.service.close()}
})
test('streamed text followed by quota error cannot fall back',async()=>{
 const t=harness(emit=>{
  delta(emit,'partial')
  emit('turn/completed',{turn:{id:'x',status:'failed',error:{codexErrorInfo:'usageLimitExceeded',message:'quota'}}})
 })
 try{assert.match(JSON.stringify(await Array.fromAsync(t.send())),/partial/);assert.equal(t.events.length,1)}
 finally{t.service.close()}
})
test('the final message can supply a missing suffix once',async()=>{
 const t=harness(emit=>{
   delta(emit,'first')
   for(let i=0;i<2;i++)emit('item/completed',{item:{id:'a',type:'agentMessage',text:'first second'}})
   complete(emit)
 })
 try{
  const r=await Array.fromAsync(t.send())
  assert.equal(r.filter(c=>c.type==='text-delta').map(c=>c.text).join('').trim(),'first second')
 }finally{t.service.close()}
})
test('retryable notification does not trigger fallback',async()=>{
 const t=harness(emit=>{
  emit('error',{error:{codexErrorInfo:'usageLimitExceeded',message:'retry'},willRetry:true})
  delta(emit,'ok');complete(emit)
 })
 try{await Array.fromAsync(t.send());assert.deepEqual(t.events,['go'])}finally{t.service.close()}
})
test('terminal quota info is retained when turn omits error details',async()=>{
 const t=harness(emit=>{
  emit('error',{error:{codexErrorInfo:'usageLimitExceeded',message:'quota'},willRetry:false})
  emit('turn/completed',{turn:{id:'x',status:'failed',error:null}})
 })
 try{await Array.fromAsync(t.send());assert.ok(t.events.includes('dsh'))}finally{t.service.close()}
})
test('no previous user text is replayed after an interrupted consecutive request',async()=>{
 const control=new AbortController()
 const t=harness(emit=>{if(!control.signal.aborted)control.abort();else{delta(emit,'ok');complete(emit)}})
 try{
   const response=await Array.fromAsync(t.send('a',[user('a','previous')],control.signal))
   assert.equal(response.at(-1).reason.kind,'aborted')
   await Array.fromAsync(t.send('b',[user('a','previous'),user('b','fresh')]))
   assert.deepEqual(t.events,['previous','fresh'])
   assert.deepEqual(t.injected,[])
 }finally{t.service.close()}
})
