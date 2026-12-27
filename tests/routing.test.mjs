import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,projection} from '../lib/index.js'
const initial={provider:'deepseek-account',model:'deepseek-flash',reasoningEffort:'max'}
const native={provider:'native-codex',model:'gpt-test'}
const other={provider:'workbuddy',model:'alt'}
async function setup(){
 const hooks={},changes=[],session={id:'s'}
 const emit=(type,data={})=>hooks['session/event'](session,{type,data})
 let current=initial
 const select=s=>{current=s;changes.push(s);emit('model/selection',s)}
 const holder={agent:{session,model:{current:()=>current,select}}}
 const host={agents:{get:()=>holder.agent},sessionProjections:{register:async()=>{}},
  storageDomain:{open:async()=>({table:()=>({get(){throw Error('unexpected state read')}}),close(){}})},
  effect:f=>f(),llm:{registerAdapter:()=>()=>{}},on:(name,f)=>{hooks[name]=f},logger:{info(){}}}
 await apply(host)
 emit('turn/start')
 return {emit,select,current:()=>current,changes,holder,dispose:()=>hooks['session/disposed'](session)}
}
test('changing back to original model cancels pending native selection',async()=>{
 const t=await setup()
 t.select(native);await Promise.resolve()
 assert.deepEqual(t.current(),initial)
 t.select(initial);t.emit('turn/end');await Promise.resolve()
 assert.deepEqual(t.current(),initial)
})
test('new selection after turn completion wins over queued choice',async()=>{
 const t=await setup()
 t.select(native);await Promise.resolve()
 t.emit('turn/end');t.select(other);await Promise.resolve()
 assert.deepEqual(t.current(),other)
})
test('disposed session cannot redirect the next agent with the same ID',async()=>{
 const t=await setup()
 t.select(native);await Promise.resolve()
 t.emit('turn/end');t.dispose()
 const calls=[]
 t.holder.agent={model:{select:s=>calls.push(s)}}
 await Promise.resolve()
 assert.equal(calls.length,0)
})
test('rapid changes use one restoration and apply only the last choice',async()=>{
 const t=await setup()
 t.select(native);t.select(other);await Promise.resolve()
 assert.deepEqual(t.current(),initial)
 t.emit('turn/end');await Promise.resolve()
 assert.deepEqual(t.changes,[native,other,initial,other])
})
test('ordinary DSH turns do not select models or touch native storage',async()=>{
 const t=await setup()
 t.select(other);t.emit('turn/end');await Promise.resolve()
 assert.deepEqual(t.changes,[other])
})
test('a later step in the same fallback turn preserves the fallback label',()=>{
 const step=(state,provider,text)=>projection.apply(state,{type:'assistant/message',data:{turn:3,message:{source:{provider,model:'test'},content:[{type:'text',text}]}}})
 const first=step(projection.init(),'native-codex','**[自动回退]** Native Codex 额度不足')
 assert.match(step(first,'workbuddy','reply').turns[3],/自动回退/)
})
