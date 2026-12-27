import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

test('install, upgrade preserving exact manifest and order, uninstall',t=>{
 const dir=fs.mkdtempSync(join(tmpdir(),'dsh-native-upgrade-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const manifest=join(dir,'package.json')
 fs.mkdirSync(join(dir,'node_modules'))
 fs.writeFileSync(manifest,JSON.stringify({dsh:{profile:{bundles:['a']}},dependencies:{}}))
 const invoke=action=>execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/profile.mjs',import.meta.url)),action,dir])
 const checkFiles=()=>{
  const plugin=join(dir,'node_modules','dsh-native-codex-session')
  assert.equal(JSON.parse(fs.readFileSync(join(plugin,'package.json'))).license,'GPL-3.0-only')
  for(const file of ['LICENSE','src/session.ts','tsconfig.json']){
   assert.deepEqual(fs.readFileSync(join(plugin,file)),fs.readFileSync(new URL('../'+file,import.meta.url)))
  }
 }
 invoke('install')
 checkFiles()
 const initial=JSON.parse(fs.readFileSync(manifest))
 initial.dsh.profile.bundles.push('b')
 const before=JSON.stringify(initial,null,4)
 fs.writeFileSync(manifest,before)
 invoke('install')
 checkFiles()
 assert.equal(fs.readFileSync(manifest,'utf8'),before)
 assert.ok(fs.existsSync(join(dir,'node_modules','dsh-native-codex-session','lib','index.js')))
 invoke('uninstall')
 assert.deepEqual(JSON.parse(fs.readFileSync(manifest)).dsh.profile.bundles,['a','b'])
})
