import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {defaults,readSettings,permissionMode,restrictions,checkedTools,prompt} from '../lib/preferences.js'
test('DSH install defaults and runtime both use DeepSeek account V4.1 Flash',()=>{
 const patch=readFileSync(new URL('../cordis.patch.yml',import.meta.url),'utf8')
 for(const [key,value] of Object.entries({fallbackProvider:'dsh',fallbackRoute:'deepseek-account',fallbackModel:'deepseek-v4.1-flash'})){
  assert.equal(defaults[key],value)
  assert.ok(patch.split(/\r?\n/).some(line=>line.trim()===key+': '+value))
 }
})
test('limits can only narrow permissions',()=>{
 assert.equal(permissionMode('read-only','workspace-write'),'read-only')
 assert.equal(permissionMode('danger-full-access','workspace-write'),'workspace-write')
 assert.equal(permissionMode('workspace-write','inherit'),'workspace-write')
 assert.throws(()=>permissionMode('unknown','inherit'))
})
test('read live DSH values only at a new turn',()=>{
 let on=false
 const source={autoFallbackOnQuotaError:{get:()=>on}}
 const prev=readSettings(source)
 on=true
 assert.equal(prev.autoFallbackOnQuotaError,false)
 assert.equal(readSettings(source).autoFallbackOnQuotaError,true)
})
test('reject bad settings',()=>{
 assert.throws(()=>readSettings({recentTurns:0}))
 assert.throws(()=>readSettings({turnTimeoutMs:999}))
 assert.throws(()=>readSettings({userInstructions:'x'.repeat(4001)}))
})
test('disabled shell means shell and unified_exec flags',()=>{
 const c=readSettings({shell:false,webSearch:false})
 assert.deepEqual(restrictions(defaults).args,[])
 assert.deepEqual(restrictions(c).disabled,['shell_tool','unified_exec'])
 assert.throws(()=>checkedTools({features:{shell_tool:false}},c))
 checkedTools({features:{shell_tool:false,unified_exec:false},web_search:'disabled'},c)
})
test('instructions are user preferences and blank is neutral',()=>{
 assert.equal(prompt('hi',''),'hi')
 assert.match(prompt('hi','custom'),/custom[\s\S]*hi$/)
})
