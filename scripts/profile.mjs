import fs from 'node:fs'
import {homedir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
const src=fileURLToPath(new URL('../',import.meta.url))
const name='dsh-native-codex-session'
const action=process.argv[2]
if(!['install','uninstall'].includes(action))throw Error('install | uninstall')
const pf=resolve(process.argv[3]??join(homedir(),'.dsh','profiles','desktop'))
const file=join(pf,'package.json'),manifest=JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))
const bundles=manifest.dsh.profile.bundles
const stamp=Date.now().toString()
const backup=join(pf,'.plugin-backup',name,stamp)
const dir=join(pf,'vendor',name),target=join(pf,'node_modules',name)
const link='link:'+dir.replaceAll('\\','/')
if(manifest.dependencies[name]&&manifest.dependencies[name]!==link)throw Error('已有同名包，拒绝覆盖')
const exists=p=>!!fs.lstatSync(p,{throwIfNoEntry:false})
if(exists(target)&&(!fs.lstatSync(target).isSymbolicLink()||resolve(fs.realpathSync(target))!==resolve(dir)))throw Error('已有同名目录，拒绝覆盖')
if(exists(dir)&&(fs.lstatSync(dir).isSymbolicLink()||!fs.existsSync(join(dir,'.native-managed'))))throw Error('已有非托管副本')
if(action==='uninstall'&&!manifest.dependencies[name])process.exit(0)
if(action==='install'&&!fs.existsSync(join(src,'lib','index.js')))throw Error('请先编译')
fs.mkdirSync(backup,{recursive:true})
fs.copyFileSync(file,join(backup,'package.json'))
console.log('Backup',backup)
const old=exists(dir),linked=exists(target)
const tmp=join(pf,'package.native-'+stamp+'.tmp')
let moved=false,created=false
try{
 if(linked)fs.unlinkSync(target)
 if(old){fs.renameSync(dir,join(backup,'previous'));moved=true}
 const unchanged=action==='install'&&manifest.dependencies[name]===link&&bundles.includes(name)
 if(action==='install'){
  fs.mkdirSync(dir,{recursive:true});created=true
  fs.writeFileSync(join(dir,'.native-managed'),'1')
  for(const f of ['lib','src','tsconfig.json','package.json','cordis.patch.yml','locale','README.md','LICENSE']){
   fs.cpSync(join(src,f),join(dir,f),{recursive:true})
  }
  fs.symlinkSync(dir,target,'junction')
  manifest.dependencies[name]=link
  if(!bundles.includes(name))bundles.push(name)
 }else{
  manifest.dsh.profile.bundles=bundles.filter(x=>x!==name)
  delete manifest.dependencies[name]
 }
 if(!unchanged){
  fs.writeFileSync(tmp,JSON.stringify(manifest,null,2)+'\n',{flag:'wx'})
  fs.renameSync(tmp,file)
 }
 console.log(action,file,dir,target)
}catch(e){
 if(created&&exists(target))fs.unlinkSync(target)
 if(created)fs.renameSync(dir,join(backup,'failed'))
 if(moved)fs.renameSync(join(backup,'previous'),dir)
 if(linked&&!exists(target))fs.symlinkSync(dir,target,'junction')
 throw e
}
