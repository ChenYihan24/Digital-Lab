import assert from 'node:assert/strict'
import proxy from '../examples/ai-proxy.mjs'
import {modelInstructions} from '../src/core/model-prompts.mjs'
const env={ALLOWED_ORIGIN:'https://lab.example',ACCESS_TOKEN:'T'.repeat(32),MODEL_ID:'test',MODEL_API_KEY:'dummy'}
const headers={Origin:env.ALLOWED_ORIGIN,Authorization:'Bearer '+env.ACCESS_TOKEN,'Content-Type':'application/json'}
const sample={task:'columns',input:JSON.stringify({task:'训练',columns:['编号','评分']})}
function call(data=sample,opts={},config=env){
 const method=opts.method||'POST'
 return proxy.fetch(new Request('https://proxy.example/assist',{headers:{...headers,...opts.headers},method,
  body:method==='POST'?JSON.stringify(data):null}),config)
}
let sent=[]
globalThis.fetch=async(url,options)=>{
 assert.equal(url,'https://api.siliconflow.cn/v1/chat/completions')
 assert.equal(options.headers.Authorization,'Bearer dummy')
 assert.equal(options.redirect,'error')
 sent.push(JSON.parse(options.body))
 return Response.json({choices:[{message:{content:'{"roles":["id","y"]}'}}]})
}
assert.equal((await call(sample,{method:'OPTIONS'})).status,204)
assert.equal((await call(sample,{method:'GET'})).status,405)
assert.equal((await call(sample,{headers:{Origin:'https://bad.example'}})).status,403)
assert.equal((await call(sample,{headers:{Authorization:'Bearer x'}})).status,401)
assert.equal((await call(sample,{},{...env,MODEL_API_KEY:''})).status,503)
for(const x of [{task:'constructor',input:'{}'},{task:'project',input:'x'.repeat(1401)},{task:'project',input:'x'.repeat(10001)},{...sample,raw:[]},{task:'columns',input:'{"task":"统计","columns":["id"],"data":[1]}'}]){
 assert.equal((await call(x)).status,400)
}
assert.equal(sent.length,0)
const r=await call()
assert.equal(r.headers.get('access-control-allow-origin'),env.ALLOWED_ORIGIN)
assert.deepEqual(await r.json(),{answer:'{"roles":["id","y"]}'})
assert.deepEqual(sent[0].messages,[{role:'system',content:modelInstructions.columns},{role:'user',content:sample.input}])
assert.equal((await call({task:'project',input:'用变量A预测评分'})).status,200)
assert.equal((await call({task:'help',input:JSON.stringify({task:'统计',title:'字段',guide:'说明'})})).status,200)
globalThis.fetch=async()=>new Response('upstream-error',{status:403})
const failure=await call()
assert.equal(failure.status,502)
assert.equal(await failure.text(),'')
console.log('Proxy origin, authorization, data boundary and upstream handling passed (mock provider)')
