import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Sessions,defaults} from '../lib/session.js'
function fake(settings){
 const questions=[],decisions=[],inputs=[],starts=[],saved=new Map()
 const ctx={agents:{get:()=>({session:{seq:1}})},workingDirectory:{get:()=>process.cwd()},sandboxPolicy:{resolve:()=>({mode:'workspace-write'})},
 approval:{request:async r=>{questions.push(r);return 'allowed-once'}}}
 const make=args=>{
  starts.push(args)
  return {init:async()=>{},account:async()=>'demo',close(){},async request(m,p){
    if(m==='config/read')return {config:{web_search:'disabled'}}
    if(m.startsWith('thread/'))return {thread:{id:'t'},cwd:p.cwd,sandbox:{type:'workspaceWrite'},approvalPolicy:'on-request',approvalsReviewer:'user'}
    if(m==='turn/start'){
      inputs.push(p.input[0].text)
      const emit=(method,params)=>this.event(method,{threadId:'t',turnId:'t1',...params})
      const item={type:'commandExecution',id:'i',command:'only-for-test'}
      emit('item/started',{item})
      decisions.push((await this.ask('item/commandExecution/requestApproval',{threadId:'t',itemId:'i'})).decision)
      emit('item/completed',{item:{...item,status:'declined'}})
      emit('item/agentMessage/delta',{itemId:'a',delta:'response'})
      emit('turn/completed',{turn:{id:'t1',status:'completed'}})
      return {turn:{id:'t1'}}
    }
  }}
 }
 const config={...defaults,...settings}
 const service=new Sessions(ctx,{get:k=>saved.get(k),put:async(k,v)=>saved.set(k,v)},config,make)
 const send=async id=>(await Array.fromAsync(service.stream({sessionId:'mock',model:'test',messages:[{role:'user',source:{kind:'user'},id,content:[{type:'text',text:'hello'}]}],signal:new AbortController().signal}))).filter(c=>c.type==='text-delta').map(c=>c.text).join('').trim()
 return {service,send,inputs,decisions,questions,starts,config}
}
test('reject mode bypasses approval UI and hides tool text',async()=>{
 const f=fake({approvalMode:'reject',toolDisplay:'silent',userInstructions:'style'})
 try{
  assert.equal(await f.send('a'),'response')
  assert.deepEqual(f.decisions,['decline'])
  assert.equal(f.questions.length,0)
  assert.match(f.inputs[0],/style[\s\S]*hello/)
 }finally{f.service.close()}
})
test('next-turn configuration switches tool flags and output detail',async()=>{
 const f=fake({})
 try{
  assert.match(await f.send('a'),/only-for-test/)
  Object.assign(f.config,{webSearch:false,toolDisplay:'compact'})
  const text=await f.send('b')
  assert.match(text,/commandExecution/)
  assert.doesNotMatch(text,/only-for-test/)
  assert.equal(f.starts.length,2)
  assert.ok(f.starts[1].some(a=>a.includes('web_search')))
  assert.deepEqual(f.decisions,['accept','accept'])
 }finally{f.service.close()}
})
