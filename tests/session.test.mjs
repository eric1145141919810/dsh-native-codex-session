import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Sessions,defaults,handoff,schema} from '../lib/session.js'
import {Server,clean,hash} from '../lib/server.js'
import {quota,bind,run} from '../lib/turn.js'
import {projection} from '../lib/index.js'
const user={id:'msg',role:'user',source:{kind:'user'},content:[{type:'text',text:'next'}]}
const messages=[{role:'system',content:[{type:'text',text:'private'}]},{...user,id:'prev'}, {role:'assistant',content:[{type:'reasoning',text:'private'},{type:'text',text:'public'}]},user]
const request={sessionId:'session',provider:'native-codex',model:'gpt-6.3-astra',messages,signal:new AbortController().signal}
function setup(error,tools=false,auto=true){
 const state=new Map(),calls=[],routes=[]
 const agent={session:{seq:16},model:{select:v=>routes.push(v)}}
 const ctx={agents:{get:()=>agent},workingDirectory:{get:()=>process.cwd()},sandboxPolicy:{resolve:()=>({mode:'read-only'})},
 llm:{isModelInCatalog:async()=>true,async *stream(o){calls.push('fallback');assert.equal(o.messages.filter(m=>m.id==='msg').length,1);yield {type:'finish',reason:{kind:'stop'}}}}}
 const make=()=>({init:async()=>{},account:async()=>'account',close(){},async request(m,p){
  calls.push(m)
  if(m.startsWith('thread/')&&m!=='thread/inject_items')return {thread:{id:'t'},cwd:p.cwd,sandbox:{type:'readOnly'},approvalPolicy:'on-request',approvalsReviewer:'user'}
  if(m==='turn/start'){
   const emit=(m,p)=>this.event(m,{threadId:'t',turnId:'x',...p})
   if(tools)emit('item/started',{item:{id:'i',type:'fileChange'}})
   if(!error)emit('item/agentMessage/delta',{itemId:'a',delta:'hello'})
   emit('turn/completed',{turn:{id:'x',status:error?'failed':'completed',error:{message:'test',codexErrorInfo:error}}})
   return {turn:{id:'x'}}
  }
 }})
 const service=new Sessions(ctx,{get:k=>state.get(k),put:async(k,v)=>state.set(k,schema.parse(v))},{...defaults,autoFallbackOnQuotaError:auto},make)
 return {calls,routes,state,service,send:(o=request)=>Array.fromAsync(service.stream(o))}
}
test('handoff filters hidden context, skips replayed calls',()=>{
 const note=handoff(messages,'',12,'cwd',defaults)
 assert.match(note,/public/);assert.doesNotMatch(note,/private/)
 assert.equal(handoff(messages,'msg',13,'cwd',defaults),'')
})
test('quota switches only once',async()=>{
 const x=setup('usageLimitExceeded')
 assert.equal((await x.send()).at(-1).reason.kind,'stop')
 assert.equal((await x.send()).at(-1).reason.failure.code,'NATIVE_DUPLICATE')
 assert.equal(x.routes.length,1);assert.equal(x.calls.filter(v=>v==='fallback').length,1)
})
test('DeepSeek account prefers the exact V4.1 Flash ID over the alias',async()=>{
 const x=setup('usageLimitExceeded')
 x.service.ctx.llm.listModels=async p=>{
  assert.equal(p,'deepseek-account')
  return [{id:'deepseek-flash',name:'DeepSeek-V4.1-Flash'},{id:'deepseek-v4.1-flash'}]
 }
 await x.send()
 assert.deepEqual(x.routes,[{provider:'deepseek-account',model:'deepseek-v4.1-flash'}])
})
test('an unversioned Flash entry for a different model cannot receive the conversation',async()=>{
 const x=setup('usageLimitExceeded')
 x.service.ctx.llm.listModels=async()=>[{id:'deepseek-flash',name:'DeepSeek-V4-Flash'}]
 assert.equal((await x.send()).at(-1).reason.failure.code,'NATIVE_NO_FALLBACK')
 assert.deepEqual(x.routes,[])
 assert.ok(!x.calls.includes('fallback'))
})
test('a saved custom route takes precedence over DeepSeek defaults',async()=>{
 const x=setup('usageLimitExceeded')
 Object.assign(x.service.config,{fallbackRoute:'workbuddy',fallbackModel:'custom'})
 await x.send()
 assert.deepEqual(x.routes,[{provider:'workbuddy',model:'custom'}])
})
for(const code of ['rateLimitExceeded','unauthorized','sandboxError','httpConnectionFailed','serverOverloaded','modelNotFound','other']){
 test('no fallback on '+code,async()=>{const x=setup(code);assert.equal((await x.send()).at(-1).reason.kind,'error');assert.equal(x.routes.length,0)})
}
test('manual only',async()=>{const x=setup('usageLimitExceeded',false,false);await x.send();assert.equal(x.routes.length,0)})
test('post-tool quota preserves progress without replay',async()=>{
 const x=setup('usageLimitExceeded',true)
 assert.match(JSON.stringify(await x.send()),/未自动重放/)
 assert.equal(x.routes.length,0)
})
test('isolation and thread reuse',async()=>{
 const x=setup()
 await Promise.all([x.send(),x.send({...request,sessionId:'other'})])
 assert.equal(x.state.size,2)
 await x.send({...request,messages:[...messages,{...user,id:'msg2'}]})
 assert.ok(x.calls.includes('thread/resume'))
})
for(const shared of [true,false])test('legacy desktop with pending jobs: '+(shared?'detach shared thread':'keep independent native thread'),async t=>{
 const x=setup();t.after(()=>x.service.close())
 assert.equal((await x.send()).at(-1).reason.kind,'stop')
 const [[key,old]]=x.state
 const pairKey=hash('desktop|'+key)
 const pair={...old,nativeCodexThreadId:'desktop-old',pair:true,autoSync:true,pendingSend:{cursor:'',end:'a',tag:'test',at:1},pendingPull:{operation:'p',messageId:'p',at:1}}
 x.state.set(pairKey,schema.parse(structuredClone(pair)))
 if(shared)x.state.set(key,{...old,nativeCodexThreadId:'desktop-old'})
 x.calls.length=0
 assert.equal((await x.send()).at(-1).reason.failure.code,'NATIVE_DUPLICATE')
 assert.deepEqual(x.calls,[])
 const next=id=>x.send({...request,messages:[{...user,id}]})
 assert.equal((await next('next')).at(-1).reason.kind,'stop')
 assert.deepEqual(x.calls,[shared?'thread/start':'thread/resume','turn/start'])
 assert.equal(x.state.get(key).nativeCodexThreadId,'t')
 x.calls.length=0
 assert.equal((await next('again')).at(-1).reason.kind,'stop')
 assert.deepEqual(x.calls,['thread/resume','turn/start'])
 assert.deepEqual(x.state.get(pairKey),pair)
})
test('unsafe permissions rejected',async()=>{
 await assert.rejects(bind({request:async()=>({thread:{id:'test'},sandbox:{type:'dangerFullAccess'}})},'cwd','read-only','model'),e=>e.code==='POLICY')
})
test('credential masking',()=>{assert.equal(clean('Bearer abc123'),'Bearer [redacted]')})
test('projection identifies provider',()=>assert.match(projection.apply(projection.init(),{type:'assistant/message',data:{turn:2,message:{source:{provider:'native-codex',model:'m'}}}}).turns[2],/Native Codex/))
test('approval maps to one-time decisions',async()=>{
 for(const ok of [true,false]){
  const s={async request(){const r=await s.ask('item/commandExecution/requestApproval',{threadId:'t',command:'echo hi'})
    assert.equal(r.decision,ok?'accept':'decline')
    s.event('turn/completed',{threadId:'t',turn:{id:'x',status:'completed'}})
    return {turn:{id:'x'}}}}
  await Array.fromAsync(run(s,{threadId:'t',approve:async()=>ok,timeout:5000,signal:request.signal}))
 }
})
test('server process exit is bounded',async()=>{
 const s=new Server(process.execPath,['-e','process.exit(3)'])
 await assert.rejects(s.init(),e=>e.code==='EXIT')
})
