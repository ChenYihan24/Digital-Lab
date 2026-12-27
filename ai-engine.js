// All model requests are opt-in. The browser worker receives only the current task.
let modelJob=null,localWorker=null,probeJob=null
const ollamaBase='http://127.0.0.1:11434/api/'
function taskSchema(task,input){
 const string={type:'string'}
 const data=task==='columns'?JSON.parse(input):null
 const properties=task==='help'?{explanation:string}:task==='columns'?{roles:{type:'array',minItems:data.columns.length,maxItems:data.columns.length,items:{type:'string',enum:data.task==='训练'?['id','g','x','y','-']:['id','group','measure','subject','time','-']}}}:
  {mode:{type:'string',enum:['train','stats','plan','']},features:string,outputs:string,group:string,batch:string,subject:string,axis:string}
 return {type:'object',properties,required:Object.keys(properties),additionalProperties:false}
}
function inBrowserModel(){
 let engine
 const report=status=>self.postMessage({status})
 async function runtime(){
  const path='@mlc-ai/web-llm@0.2.89/lib/index.js'
  const integrity='sha384-Ref84b4rj3w459Bs/OGwaU2/d/XWiolN9Bp7MM/4sEPtBCVvkEGEHGmJ5NbiNj/A'
  const urls=['https://cdn.jsdelivr.net/npm/'+path,'https://unpkg.com/'+path]
  const cache=await caches.open('digital-lab/runtime')
  let bytes
  const saved=await cache.match(urls[0])
  if(saved){
   const buf=await saved.arrayBuffer()
   if('sha384-'+btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-384',buf))))===integrity)bytes=buf
  }
  for(const url of urls){
   if(bytes)break
   const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),45000)
   try{
    const file=await fetch(url,{integrity,signal:ctrl.signal,credentials:'omit'})
    if(file.ok){bytes=await file.arrayBuffer();await cache.put(urls[0],new Response(bytes))}
   }catch{report('推理组件下载失败，正在检查备用来源…')}finally{clearTimeout(timer)}
  }
  if(!bytes)throw Error('runtime')
  const address=URL.createObjectURL(new Blob([bytes],{type:'text/javascript'}))
  try{return await import(address)}finally{URL.revokeObjectURL(address)}
 }
 self.onmessage=async e=>{
  const {messages,size,schema}=e.data
  let step='设备检测'
  try{
   if(!engine){
    const adapter=await self.navigator.gpu?.requestAdapter()
    if(!adapter)throw Error('gpu')
    if(!self.caches)throw Error('storage')
    const variant=adapter.features.has('shader-f16')?'q4f16_1':'q4f32_1'
    step='组件下载'
    report('正在检查本机缓存与推理组件…')
    const lib=await runtime(),model='Qwen3-'+size+'-'+variant+'-MLC'
    let last='',updated=Date.now()
    const progress=r=>{
     const pct=Math.round(r.progress*100)
     const loading=/loading model from cache/i.test(r.text)
     const shards=r.text.match(/\[(\d+\/\d+)\]/)?.[1]
     if(/fetch.*param/i.test(r.text))step='模型分片下载'
     if(loading)step='模型载入显存'
     const info=loading?'将已缓存的模型载入显存':/fetch.*param/i.test(r.text)?'检查缓存并下载缺失分片':'初始化模型'
     last='Qwen3 '+size+' · '+info+' '+pct+'%'+(shards?'（'+shards+'）':'')
     updated=Date.now();report(last)
    }
    step='模型配置加载'
    last='正在读取模型配置和分词器…';report(last)
    const tick=setInterval(()=>{
     const sec=Math.floor((Date.now()-updated)/1000)
     if(sec>=10)report(last+' · 已等待 '+sec+' 秒，可停止后重试，已缓存的分片可复用。')
    },5000)
    try{
     engine=await lib.CreateMLCEngine(model,{initProgressCallback:progress},{context_window_size:4096})
    }finally{clearInterval(tick)}
   }
   step='本机推理'
   report('模型已就绪，正在本机解析…')
   const res=await engine.chat.completions.create({messages,temperature:0,max_tokens:480,stream:false,response_format:{type:'json_object',schema:JSON.stringify(schema)},extra_body:{enable_thinking:false}})
   self.postMessage({answer:res.choices[0].message.content})
  }catch(e){
   const reason=e.message==='gpu'?'未找到可用的 WebGPU 设备。':/quota|storage|cachestorage/i.test(e.name+' '+e.message)?'无法保存模型，请检查浏览器存储空间或隐私模式。':
    /memory|device lost|buffer size/i.test(e.message)?'显存不足或设备断开，请关闭其他占用显存的应用。':
    e.message==='runtime'?'无法获取 WebLLM 组件，请检查网络。':step==='本机推理'?'请缩短描述，或试用另一种解析方式。':'请检查 Hugging Face 和 GitHub 连接，再点一次重试。'
   self.postMessage({failure:step+'失败。'+reason})
  }
 }
}
function enginePanel(id){
 return '<div class="engine"><label>解析方式<select id="'+id+'Engine" onchange="engineChoice(this)">'+
 '<option value="basic">快速识别 · 离线规则</option><option value="web">浏览器 AI · Qwen3 0.6B（轻量）</option><option value="web17">浏览器 AI · Qwen3 1.7B</option><option value="ollama">本机服务 · Ollama</option><option value="proxy">自有云端代理 · 可选</option></select></label>'+
 '<div class="engineHelp">无需下载或登录。按常见实验表述和列名识别，仅供核对。</div>'+
 '<div class="ollamaConfig" hidden><div class="row"><button type="button" onclick="probeOllama(\''+id+'\')">检测本机模型</button><select aria-label="本机模型" id="'+id+'Model"><option value="">自动选择已安装的小模型</option></select></div>'+
 '<details><summary>第一次用 Ollama？</summary><p>Windows 用户先安装 Ollama，运行 <code>ollama pull qwen3:0.6b</code>。退出托盘程序后，双击项目中的 Start-DigitalLab.cmd。保持服务窗口打开，允许浏览器访问本机网络。无需公开端口或填写密钥。</p><p><a href="https://ollama.com/download" target="_blank" rel="noopener noreferrer">Ollama 官网</a>　<a href="https://github.com/ChenYihan24/Digital-Lab/blob/main/ASSISTANT.md" target="_blank" rel="noopener noreferrer">安装与连接说明</a></p></details></div>'+
 '<div class="proxyConfig" hidden><label>可信代理的 HTTPS 地址<input type="url" autocomplete="off" placeholder="https://…/assist"></label><label>代理访问码（勿填模型 API 密钥）<input type="password" autocomplete="off"></label></div></div>'
}
function engineChoice(el){
 releaseEngine()
 if(el.id==='columnEngine')clearProposal()
 if(el.id==='whyEngine')clearExplanation()
 if(el.id==='studyEngine')$('studyStatus').textContent=''
 const scope=el.closest('.engine')
 $(el.id.replace('Engine','Basic')).hidden=el.value==='basic'
 scope.querySelector('.ollamaConfig').hidden=el.value!=='ollama'
 scope.querySelector('input[type=password]').value=''
 scope.querySelector('.proxyConfig').hidden=el.value!=='proxy'
 scope.querySelector('.engineHelp').textContent={
 basic:'无需下载或登录。按常见实验表述和列名识别，仅供核对。',
 web:'首次约 0.35 GB，需要 WebGPU。从 jsDelivr 或 unpkg、Hugging Face 和 GitHub 下载组件，内容在本机处理。中断可重试，复用已缓存分片。',
 web17:'首次约 1 GB 以上，需要 WebGPU 与更多显存。下载来自 jsDelivr 或 unpkg、Hugging Face 和 GitHub。内容在本机处理。',
 ollama:'只访问本机 127.0.0.1:11434。检测只读取模型列表，不发送表单。生成时优先用本机已有的 Qwen3 0.6B 或 1.7B。',
 proxy:'需要自行部署兼容代理。预览并确认后才会发送，代理和模型服务方均会收到内容。请先去除敏感信息。'
 }[el.value]
}
function webSize(engine){return engine==='web'?'0.6B':engine==='web17'?'1.7B':''}
function localNames(data){
 return [...new Set((Array.isArray(data?.models)?data.models:[]).filter(x=>x&&!x.remote_host&&!x.remote_model&&/^qwen3:(?:0\.6b|1\.7b|4b|8b|14b|32b|latest)(?:-q[0-9a-z_]+)?$/i.test(x.name)).map(x=>x.name))].sort((a,b)=>parseFloat(a.slice(6))-parseFloat(b.slice(6)))
}
function connectionHint(){
 return '无法连接本机 Ollama。请启动服务，允许浏览器访问本机网络，并检查 OLLAMA_ORIGINS。'
}
async function getLocalModel(id,signal,detect=false){
 const select=$(id+'Model'),previous=select.value
 const guard=new AbortController(),abort=()=>guard.abort()
 signal.addEventListener('abort',abort,{once:true})
 const timer=setTimeout(abort,15000)
 let names
 try{
  const r=await fetch(ollamaBase+'tags',{signal:guard.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error'})
  if(!r.ok)throw Error('tags')
  names=localNames(await r.json())
 }catch{throw Error(connectionHint())}
 finally{clearTimeout(timer);signal.removeEventListener('abort',abort)}
 if(signal.aborted||select!==$(id+'Model'))throw Error('已取消检测。')
 const choice=names.includes(previous)?previous:names.find(n=>/^qwen3:(0\.6|1\.7)b/i.test(n))||''
 select.replaceChildren(new Option(names.length?'请选择本机模型':'未发现支持的模型',''),...names.map(n=>new Option(n,n)))
 select.value=choice
 if(!names.length)throw Error('服务已连接，未发现本地 Qwen3。请运行 ollama pull qwen3:0.6b 后重新检测。')
 if(!detect&&previous&&!names.includes(previous))throw Error('上次选择的模型已不可用，请重新选择。')
 if(!choice)throw Error('服务已连接，请在列表中选定本机模型。')
 return choice
}
async function probeOllama(id){
 if(modelJob||probeJob)return
 const job=probeJob=new AbortController(),status=$(id+'Status')
 status.textContent='正在检测本机服务…'
 try{
  const name=await getLocalModel(id,job.signal,true)
  if(!job.signal.aborted)status.textContent='已连接 · '+name+'，可以开始解析。'
 }catch(e){if(!job.signal.aborted)status.textContent=e.message}
 finally{if(job===probeJob)probeJob=null}
}
function useOffline(id){
 const field=$(id+'Engine')
 if(modelJob||!field)return
 field.value='basic';engineChoice(field);$(id+'Run').click()
}
function parseModelReply(raw){
 if(typeof raw!=='string'||raw.length>12000)throw Error('回复格式无效，请改用快速识别。')
 let v
 try{v=JSON.parse(raw.replace(/<think>[\s\S]*?<\/think>/g,'').replace(/^\s*\x60{3}(json)?\s*|\s*\x60{3}\s*$/gi,'').trim())}catch{}
 if(!v||typeof v!=='object'||Array.isArray(v))throw Error('无法识别模型回复，请改用快速识别或手动填写。')
 return v
}
function stopModel(){
 if(probeJob){probeJob.abort();probeJob=null}
 if(modelJob){modelJob.abort();modelJob=null}
}
function releaseEngine(){
 stopModel()
 if(localWorker){localWorker.terminate();localWorker=null}
}
function confirmTransmission(endpoint,task,input){
 const panel=document.createElement('dialog')
 if(!panel.showModal)throw Error('浏览器无法完整预览待发送内容。请换用系统浏览器或快速识别。')
 panel.id='sendPreview'
 panel.innerHTML='<h2>确认发给云端的内容</h2><p>以下内容将交给代理及其模型服务方。请检查是否含有敏感信息，特别是误选为表头的样本数据。</p><strong>'+esc(endpoint)+'</strong><pre>'+esc(JSON.stringify({task,input},null,2))+'</pre><form method="dialog" class="row"><button value="cancel" autofocus>取消</button><button class="pri" value="send">确认发送一次</button></form>'
 document.body.append(panel)
 return new Promise(resolve=>{
  panel.onclose=()=>{panel.remove();resolve(panel.returnValue==='send')}
  panel.showModal()
 })
}
async function askModel(id,task,input){
 const field=$(id+'Engine'),engine=field.value,status=$(id+'Status'),run=$(id+'Run'),cancel=$(id+'Cancel')
 if(engine==='basic')return null
 if(probeJob)throw Error('请等待检测完成。')
 const size=webSize(engine),local=engine==='ollama',select=$(id+'Model')
 if(modelJob)throw Error('请先结束当前解析。')
 if(input.length>1400)throw Error('内容过长，请精简后再试或使用快速识别。')
 let endpoint='',credential=''
 if(engine==='proxy'){
  const [addr,code]=field.closest('.engine').querySelectorAll('input')
  let url
  try{url=new URL(addr.value.trim())}catch{}
  if(!url||url.protocol!=='https:'||url.username||url.password||url.search||url.hash||!code.value.trim())throw Error('请填写可信 HTTPS 代理地址及访问码。')
  endpoint=url.href;credential=code.value.trim();code.value=''
  if(!await confirmTransmission(endpoint,task,input)||field!==$(id+'Engine')||field.value!==engine)throw Error('已取消发送。')
 }
 if(size&&(!window.isSecureContext||!navigator.gpu||typeof Worker==='undefined'))throw Error('此环境不支持 WebGPU。可选择快速识别，问卷功能不受影响。')
 const controller=new AbortController()
 modelJob=controller;run.disabled=true;cancel.hidden=false;field.disabled=true
 let timeout=false
 if(local)select.disabled=true
 $(id+'Basic').disabled=true
 const timer=setTimeout(()=>{timeout=true;controller.abort()},size?900000:local?180000:65000)
 const messages=[{role:'system',content:modelInstructions[task]},{role:'user',content:input}]
 status.textContent='正在解析…'
 try{
  let raw
  if(size){
   raw=await new Promise((resolve,reject)=>{
    if(!localWorker){
     const url=URL.createObjectURL(new Blob(['('+inBrowserModel.toString()+')()'],{type:'text/javascript'}))
     try{localWorker=new Worker(url,{type:'module'})}finally{URL.revokeObjectURL(url)}
    }
    const fail=m=>{localWorker?.terminate();localWorker=null;reject(Error(m))}
    controller.signal.onabort=()=>fail('已取消')
    localWorker.onerror=()=>fail('浏览器无法加载 AI。可切换到快速识别。')
    localWorker.onmessage=({data})=>{
     if(data.status)status.textContent=data.status
     else if(data.failure)fail(data.failure)
     else resolve(data.answer)
    }
    localWorker.postMessage({messages,size,schema:taskSchema(task,input)})
   })
  }else{
   const model=local?await getLocalModel(id,controller.signal):''
   if(local)status.textContent='已连接 · '+model+'，正在本机解析…'
   const res=await fetch(local?ollamaBase+'chat':endpoint,{
    method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:controller.signal,
    headers:{'Content-Type':'application/json',...(!local?{'Authorization':'Bearer '+credential}:{})},
    body:JSON.stringify(local?{model,messages,think:false,stream:false,format:taskSchema(task,input),options:{temperature:0,num_predict:480,num_ctx:4096}}:{task,input})
   })
   if(!res.ok)throw Error(local?'本机模型返回 HTTP '+res.status+'。请检查运行内存和模型版本。':'HTTP '+res.status)
   const data=await res.json()
   raw=local?data.message?.content:data.answer
  }
  if(field!==$(id+'Engine')||controller.signal.aborted)throw Error('已取消')
  return parseModelReply(raw)
 }catch(e){
  if(controller.signal.aborted)throw Error(timeout?'解析超时，请改用快速识别。':'已取消，未应用任何建议。')
  if(size||e.message.startsWith('无法识别模型'))throw e
  if(local)throw e instanceof TypeError?Error(connectionHint()):e
  throw Error('未能获得代理回复，请检查代理地址、访问码和服务额度。')
 }finally{
  clearTimeout(timer);controller.signal.onabort=null
  if(modelJob===controller)modelJob=null
  run.disabled=false;cancel.hidden=true;field.disabled=false
  if(local)select.disabled=false
  if($(id+'Basic'))$(id+'Basic').disabled=false
 }
}
function engineButtons(id,label,action){
 return '<div class="row"><button id="'+id+'Run" class="pri" onclick="'+action+'">'+label+'</button><button id="'+id+'Cancel" hidden onclick="stopModel()">停止解析</button><button id="'+id+'Basic" onclick="useOffline(\''+id+'\')" hidden>改用离线规则并继续</button><span role="status" class="engineStatus" id="'+id+'Status"></span></div>'
}
