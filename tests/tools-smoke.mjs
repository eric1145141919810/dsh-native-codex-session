import {Server} from '../lib/server.js'
import {checkedTools,readSettings,restrictions} from '../lib/preferences.js'
const c=readSettings({shell:false,webSearch:false,browser:false,apps:false,viewImage:false,imageGeneration:false})
const {args,disabled}=restrictions(c)
const s=new Server(undefined,['app-server','--stdio','--forced-login-method','chatgpt',...args])
try{
 await s.init()
 const {config}=await s.request('config/read',{cwd:process.cwd()})
 checkedTools(config,c)
 console.log('Verified disabled in CLI config:',disabled.join(', '),'web_search',config.web_search)
}finally{s.close()}
