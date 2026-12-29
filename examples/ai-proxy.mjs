// Optional Cloudflare Worker. This file isn't included in the application build.
// Set secrets in the hosting service, never in this repository or in index.html.
import {modelInstructions} from '../src/core/model-prompts.mjs'

function keys(o,...allowed){
 return !!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===allowed.length&&allowed.every(k=>Object.hasOwn(o,k))
}
function validInput(task,input){
 if(typeof input!=='string'||!input.trim()||input.length>1400)return false
 if(task==='project')return true
 const v=JSON.parse(input)
 if(task==='columns')return keys(v,'task','columns')&&['训练','统计'].includes(v.task)&&Array.isArray(v.columns)&&
  v.columns.length>0&&v.columns.length<=80&&v.columns.every(s=>typeof s==='string'&&s.trim())
 return task==='help'&&keys(v,'task','title','guide')&&[v.task,v.title,v.guide].every(s=>typeof s==='string'&&s.trim())
}
async function readBody(request){
 const reader=request.body.getReader(),decoder=new TextDecoder()
 let n=0,str=''
 for(;;){
  const {value,done}=await reader.read()
  if(done)return JSON.parse(str+decoder.decode())
  n+=value.length
  if(n>10000){await reader.cancel();throw Error('size')}
  str+=decoder.decode(value,{stream:true})
 }
}
export default {
 async fetch(request,env){
  const origin=request.headers.get('Origin')
  if(!origin||origin!==env.ALLOWED_ORIGIN||!/^https:\/\/[^/?#]+$/.test(origin))return new Response(null,{status:403})
  const headers={'Access-Control-Allow-Origin':origin,'Vary':'Origin','Cache-Control':'no-store',
    'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'}
  const reply=(status,answer)=>answer===undefined?new Response(null,{status,headers}):Response.json({answer},{headers})
  if(new URL(request.url).pathname!=='/assist')return reply(404)
  if(request.method==='OPTIONS')return reply(204)
  if(request.method!=='POST')return reply(405)
  if(!env.MODEL_API_KEY||!env.MODEL_ID||!env.ACCESS_TOKEN||env.ACCESS_TOKEN.length<24)return reply(503)
  if(request.headers.get('Authorization')!=='Bearer '+env.ACCESS_TOKEN)return reply(401)
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return reply(415)
  let payload
  try{
   payload=await readBody(request)
   if(!keys(payload,'task','input')||!validInput(payload.task,payload.input))return reply(400)
  }catch{return reply(400)}
  const {task,input}=payload
  try{
   const res=await fetch('https://api.siliconflow.cn/v1/chat/completions',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(55000),
    headers:{Authorization:'Bearer '+env.MODEL_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({model:env.MODEL_ID,stream:false,temperature:0,max_tokens:512,
     messages:[{role:'system',content:modelInstructions[task]},{role:'user',content:input}]})
   })
   if(!res.ok)return reply(502)
   const answer=(await res.json()).choices?.[0]?.message?.content
   if(typeof answer!=='string'||!answer.trim()||answer.length>12000)return reply(502)
   return reply(200,answer)
  }catch{return reply(502)}
 }
}
