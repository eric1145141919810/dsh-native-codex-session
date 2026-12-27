import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import fs from 'node:fs'
test('DSH turn location and model selection use public slots',()=>{
 const slots=new Map()
 const ctx={slots:{inject:(_,fn)=>fn(),register:({name},f)=>slots.set(name,f)}}
 const React={useSyncExternalStore:(_,get)=>get(),createElement:(tag,props,...children)=>({tag,props,children})}
 const sandbox={window:{__ModuleLoader__:{load:o=>o.factory(()=>React).apply(ctx)}}}
 vm.runInNewContext(fs.readFileSync(new URL('../lib/client.js',import.meta.url),'utf8'),sandbox)
 const useProjection=k=>k==='modelSelection'?{next:{provider:'native-codex',model:'test'}}:{turns:{1:'Native Codex · test'}}
 assert.equal(slots.get('conversation.chat.turnTail')({turn:{turn:1},useProjection}).props.title,'Native Codex · test')
 const input=slots.get('conversation.input.right')({useProjection})
 assert.equal(input.props.title,'Native Codex · test')
 assert.equal(input.children.length,2)
 assert.equal(input.children.at(-1).props['aria-label'],'Native Codex 设置')
})
