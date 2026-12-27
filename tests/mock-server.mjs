import {createInterface} from 'node:readline'
const mode=process.argv[2],send=m=>process.stdout.write(JSON.stringify(m)+'\n')
const event=(method,params)=>send({method,params:{threadId:'t',turnId:'x',...params}})
for await(const line of createInterface({input:process.stdin})){
 const {method,id,params,result}=JSON.parse(line)
 const reply=result=>send({id,result})
 if(method==='initialize')reply({})
 if(method==='account/read')reply({userId:'mock',account:{type:'chatgpt'}})
 if(method==='thread/start'||method==='thread/resume')reply({thread:{id:'t'},cwd:params.cwd,sandbox:{type:'readOnly'},approvalsReviewer:'user',approvalPolicy:'on-request'})
 if(method==='thread/inject_items')reply({})
 if(method==='turn/start'){
  reply({turn:{id:'x'}})
  event('item/agentMessage/delta',{threadId:'other',itemId:'private',delta:'MUST_NOT_LEAK'})
  event('item/started',{item:{type:'reasoning',id:'r',text:'MUST_NOT_LEAK'}})
  if(mode==='approval')send({method:'item/commandExecution/requestApproval',id:901,params:{threadId:'t',turnId:'x',command:'echo redacted',itemId:'i'}})
  if(mode==='quota')event('turn/completed',{turn:{id:'x',status:'failed',error:{message:'usage',codexErrorInfo:'usageLimitExceeded'}}})
  if(mode==='invalid')process.stdout.write('no-json\n')
 }
 if(id===901){
  event('item/agentMessage/delta',{itemId:'a',delta:result.decision})
  event('item/completed',{item:{id:'a',type:'agentMessage',text:result.decision}})
  event('turn/completed',{turn:{id:'x',status:'completed'}})
 }
 if(method==='turn/interrupt')reply({})
}
