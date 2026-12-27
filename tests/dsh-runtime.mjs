// Run against an unpacked copy of the target DSH runtime. No network access needed.
import {createRequire} from 'node:module'
import {pathToFileURL,fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {apply} from '../lib/index.js'
import {Server} from '../lib/server.js'
import {block} from '../lib/session.js'
const req=createRequire(resolve(process.argv[2],'package.json'))
const load=spec=>import(pathToFileURL(req.resolve(spec)).href)
// A directory linked from the profile has no local node_modules. Reproduce the host entry point.
const originalEntry=process.argv[1]
try{
 process.argv[1]=req.resolve('@deepseek-ai/dsh-desktop-host')
 const {Config}=await import('../lib/index.js?desktop-linked')
 assert.equal(typeof Config?.toJSON,'function','linked plugin must expose the DSH settings form')
 for(const key of ['recentTurns','userInstructions','autoFallbackOnQuotaError','toolDisplay']){
  assert.equal(Config.dict[key].meta.volatile,true)
 }
 console.log('PASS linked desktop settings',Object.keys(Config.dict).length)
}finally{process.argv[1]=originalEntry}
const {Context}=await load('@deepseek-ai/cordis')
const {LlmRuntime,LlmAdapter,BlockAssembler,createUserMessage}=await load('@deepseek-ai/dsh-llm')
const ctx=new Context(),llm=new LlmRuntime(ctx)
const table=new Map(),routes=[],events=[],agent={session:{id:'runtime-test',seq:5},model:{select:r=>routes.push(r)}}
let adapter,count=0
const register=llm.registerAdapter.bind(llm)
const host={llm:{registerAdapter:(routes,a)=>{adapter=a;return register(routes,a)},
 listModels:llm.listModels.bind(llm),isModelInCatalog:llm.isModelInCatalog.bind(llm),stream:llm.stream.bind(llm)},
 agents:{get:()=>agent},sandboxPolicy:{resolve:()=>({mode:'read-only'})},workingDirectory:{get:()=>process.cwd()},
 storageDomain:{open:async()=>({table:()=>({get:k=>table.get(k),put:async(k,v)=>table.set(k,v)})})},
 sessionProjections:{register:async()=>{}},on:(name,fn)=>{events.push(name);return ctx.on(name,fn)},effect:f=>f(),logger:console}
await apply(host)
assert.ok(events.includes('session/event'))
assert.deepEqual(events.sort(),['session/disposed','session/event'])
adapter.models=[{model:'test',supportedReasoningEfforts:[]}];adapter.expires=Infinity
adapter.service.create=()=>new Server(process.execPath,[fileURLToPath(new URL('./mock-server.mjs',import.meta.url)),'quota'])
const account='deepseek-account'
const {resolveAdapterOptions}=await load('@deepseek-ai/dsh-llm-deepseek')
const catalog=resolveAdapterOptions({}).models
const flash=catalog.find(m=>m.id==='deepseek-v4.1-flash')??
 catalog.find(m=>m.id==='deepseek-flash'&&m.name.toLowerCase()==='deepseek-v4.1-flash')
assert.ok(flash,'DSH built-in DeepSeek catalog must include V4.1 Flash')
register([account],new class extends LlmAdapter{
 async listModels(){return [{provider:account,id:flash.id,name:flash.name}]}
 async *stream(o){
  count++
  assert.equal(o.messages.length,1)
  yield* block('DSH_RESULT')
  yield {type:'finish',reason:{kind:'stop'}}
 }
}())
const messages=[createUserMessage({source:{kind:'user'},content:[{type:'text',text:'run once'}]})]
try{
 const signal=new AbortController().signal
 const call=await llm.prepareCall({provider:'native-codex',model:'test'},signal)
 const assembler=new BlockAssembler()
 for await(const chunk of call.stream({...call.config,sessionId:'integration',signal,messages}))assembler.push(chunk)
 assert.deepEqual(assembler.finish,{kind:'stop'})
 assert.equal(count,1)
 assert.deepEqual(routes,[{provider:account,model:flash.id}])
 assert.equal(assembler.blocks()[1].text,'DSH_RESULT')
 console.log('PASS',assembler.blocks().map(b=>b.text))
}finally{adapter.service.close()}
