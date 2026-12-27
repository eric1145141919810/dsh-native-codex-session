import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import fs from 'node:fs'
import {defaults} from '../lib/preferences.js'
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.style={}}
 appendChild(child){this.children.push(child)}
 replaceChildren(){this.children=[]}
 setAttribute(k,v){this[k]=v}
 addEventListener(){}
 showModal(){}
 focus(){this.focused=true}
 close(){this.closed=true}
 click(){if(!this.disabled)return this.onclick()}
 find(fn){if(fn(this))return this;for(const c of this.children){const match=c.find(fn);if(match)return match}}
 querySelector(q){return this.find(e=>q===e.tag||q==='[name="'+e.name+'"]')}
 select(){this.selected=true}
 scrollIntoView(){this.scrolled=true}
}
async function panel(loadError=false){
 const slots={},changes=[],body=new Element('body')
 const settings={describe:async()=>({ok:true,value:{writable:true,namespaces:[{ns:'native-codex-session',value:{...defaults},revision:1}]}}),
  update:async(_,diff)=>{changes.push(diff);return {ok:true,value:{revision:2}}}}
 const directory={load:async()=>({groups:[{id:'native-codex',name:'Native Codex',models:[{id:'example',name:'Sample'}]},
  {id:'deepseek-account',name:'DeepSeek',models:[{id:'deepseek-flash',name:'DeepSeek-V4.1-Flash'}]},
  {id:'workbuddy',name:'WorkBuddy',models:[{id:defaults.fallbackModel,name:'Flash'}]}]}),
  select:async v=>{changes.push(v);return {ok:true}}}
 if(loadError)directory.load=async()=>{throw Error('catalog unavailable')}
 const ctx={modelDirectories:{directoryFor:()=>directory},remote:{settings},slots:{inject:(_,fn)=>fn(),register:({name},f)=>slots[name]=f}}
 const react={useSyncExternalStore:(_,get)=>get(),createElement:(tag,props,...children)=>({tag,props,children})}
 const sandbox={document:{body,getElementById:()=>null,createElement:tag=>new Element(tag)},localStorage:{getItem(){},setItem:(_,v)=>changes.push(JSON.parse(v))},window:{__ModuleLoader__:{load:o=>o.factory(()=>react).apply(ctx)}}}
 vm.runInNewContext(fs.readFileSync(new URL('../lib/client.js',import.meta.url),'utf8'),sandbox)
 slots['conversation.input.right']({useProjection:()=>null}).children.at(-1).props.onClick()
 await new Promise(r=>setImmediate(r))
 const find=s=>body.find(e=>e.textContent===s||e.name===s||e.type===s)
 function input(k,v){const e=find(k);e.value=e.valueAsNumber=v;e.oninput()}
 return {box:body.children[0],find,changes,input}
}
test('no selection and unchanged settings produce no writes',async()=>{
 const {find,changes,box}=await panel()
 await find('保存').click()
 assert.ok(box.closed);assert.equal(changes.length,0)
})
test('hidden recent count cannot block switching to full context',async()=>{
 const {find,input,changes,box}=await panel()
 find('回退与上下文').click()
 input('recentTurns',NaN)
 const mode=box.find(e=>e.tag==='select'&&e.children.some(c=>c.value==='full'))
 mode.value='full';mode.onchange()
 await find('保存').click()
 assert.equal(box.closed,true)
 assert.equal(JSON.stringify(changes),'[{"syncMode":"full"}]')
})
test('when catalog fails, instructions and timeout stay editable without changing routes',async()=>{
 const {find,input,changes,box}=await panel(true)
 input('seconds',75);await find('保存').click()
 assert.equal(box.closed,true)
 assert.equal(JSON.stringify(changes),'[{"turnTimeoutMs":75000}]')
})
test('resetting the draft discards edits across tabs with no side effects',async()=>{
 const {find,input,changes,box}=await panel()
 input('seconds',75);find('界面').click();input('nativeName','Other')
 find('撤销修改').click()
 assert.equal(find('nativeName').value,'Native Codex')
 await find('保存').click()
 assert.equal(box.closed,true);assert.equal(changes.length,0)
})
test('multi-word model search saves the selected route only',async()=>{
 const {input,find,changes}=await panel()
 input('search','NATIVE example')
 find('Sample · Native Codex').click()
 assert.equal(changes.length,0)
 await find('保存').click()
 assert.equal(changes.length,1);assert.equal(changes[0].model,'example')
})
test('account Flash alias displays without silently rewriting the default',async()=>{
 const {find,changes}=await panel()
 find('回退与上下文').click()
 assert.equal(find('provider').value,'deepseek-account')
 assert.equal(find('model').value,'deepseek-flash')
 assert.ok(!find('当前选择未在目录中列出。请核对提供方和模型。'))
 await find('保存').click()
 assert.equal(changes.length,0)
})
test('backup search excludes native and cancel discards draft appearance',async()=>{
 const {find,input,changes}=await panel()
 find('回退与上下文').click()
 input('search','native')
 assert.ok(find('没有匹配项，当前选择保持不变。'))
 input('search','flash');assert.ok(find('Flash · WorkBuddy'))
 find('界面').click();input('nativeName','Demo')
 assert.ok(find('● Demo'))
 find('取消').click();assert.equal(changes.length,0)
})
test('invalid draft focuses original tab, correction saves only one field',async()=>{
 const {find,input,changes}=await panel()
 input('seconds',0);find('界面').click();await find('保存').click()
 assert.equal(find('seconds')['aria-invalid'],'true')
 assert.equal(changes.length,0)
 input('seconds',60);await find('保存').click()
 assert.equal(JSON.stringify(changes),'[{"turnTimeoutMs":60000}]')
})

test('settings work without a command service and have no desktop tab',async()=>{
 const {find}=await panel()
 for(const label of ['模型','回退与上下文','附加指令','权限与工具','界面'])find(label).click()
 assert.equal(find('跨端接续'),undefined)
})
