// Network access is opt-in, only on an explicit request. No third-party scripts on page load.
let modelJob=null,localWorker=null
function inBrowserModel(){
 let engine
 self.onmessage=async e=>{
  const {messages}=e.data
  try{
   if(!engine){
    if(!self.navigator.gpu)throw Error('gpu')
    const adapter=await self.navigator.gpu.requestAdapter()
    if(!adapter)throw Error('gpu')
    const variant=adapter.features.has('shader-f16')?'q4f16_1':'q4f32_1'
    self.postMessage({status:'正在加载本地推理组件…'})
    const file=await fetch('https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/lib/index.js',{credentials:'omit',integrity:'sha384-Ref84b4rj3w459Bs/OGwaU2/d/XWiolN9Bp7MM/4sEPtBCVvkEGEHGmJ5NbiNj/A'})
    if(!file.ok)throw Error('load')
    const address=URL.createObjectURL(new Blob([await file.arrayBuffer()],{type:'text/javascript'}))
    let lib
    try{lib=await import(address)}finally{URL.revokeObjectURL(address)}
    self.postMessage({status:'正在加载 Qwen3，首次使用需下载模型…'})
    engine=await lib.CreateMLCEngine('Qwen3-1.7B-'+variant+'-MLC',{initProgressCallback:r=>self.postMessage({status:'加载 Qwen3 · '+Math.round(r.progress*100)+'%'})})
   }
   self.postMessage({status:'模型已就绪，正在本机提取字段…'})
   const res=await engine.chat.completions.create({messages,temperature:0,max_tokens:450,stream:false,response_format:{type:'json_object'},extra_body:{enable_thinking:false}})
   self.postMessage({answer:res.choices[0].message.content})
  }catch(e){self.postMessage({failure:e.message==='gpu'?'当前设备不支持 WebGPU，请改用快速识别。':'未能加载模型或生成结果。请检查网络与显存，或改用快速识别。'})}
 }
}
function enginePanel(id){
 return '<div class="engine"><label>解析方式<select id="'+id+'Engine" onchange="engineChoice(this)">'+
 '<option value="basic">快速识别 · 离线规则</option><option value="web">浏览器 AI · Qwen3</option><option value="ollama">本机服务 · Ollama</option><option value="proxy">自有云端代理 · 可选</option></select></label>'+
 '<div class="engineHelp">无需下载或登录。按常见实验表述和列名识别，仅供核对。</div>'+
 '<div class="proxyConfig" hidden><label>可信代理的 HTTPS 地址<input type="url" autocomplete="off" placeholder="https://…/assist"></label><label>代理访问码（勿填模型 API 密钥）<input type="password" autocomplete="off"></label></div></div>'
}
function engineChoice(el){
 releaseEngine()
 if(el.id==='columnEngine')clearProposal()
 if(el.id==='whyEngine')clearExplanation()
 if(el.id==='studyEngine')$('studyStatus').textContent=''
 const scope=el.closest('.engine')
 scope.querySelector('input[type=password]').value=''
 scope.querySelector('.proxyConfig').hidden=el.value!=='proxy'
 scope.querySelector('.engineHelp').textContent={
 basic:'无需下载或登录。按常见实验表述和列名识别，仅供核对。',
 web:'首次从 jsDelivr、Hugging Face 和 GitHub 下载组件与模型，约 1 GB 以上，需要 WebGPU 和约 2–3 GB 显存。按流量计费的网络请谨慎。文本在本机处理。',
 ollama:'仅连接本机 127.0.0.1:11434 的 qwen3:1.7b。请先启动 Ollama，下载模型并允许当前网页来源。',
 proxy:'需要自行部署兼容代理。预览并确认后才会发送，代理和模型服务方均会收到内容。请先去除敏感信息。'
 }[el.value]
}
function parseModelReply(raw){
 if(typeof raw!=='string'||raw.length>12000)throw Error('回复格式无效，请改用快速识别。')
 let v
 try{v=JSON.parse(raw.replace(/<think>[\s\S]*?<\/think>/g,'').replace(/^\s*\x60{3}(json)?\s*|\s*\x60{3}\s*$/gi,'').trim())}catch{}
 if(!v||typeof v!=='object'||Array.isArray(v))throw Error('无法识别模型回复，请改用快速识别或手动填写。')
 return v
}
function stopModel(){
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
 if(engine==='web'&&(!window.isSecureContext||!navigator.gpu||typeof Worker==='undefined'))throw Error('此环境不支持 WebGPU。可选择快速识别，问卷功能不受影响。')
 const controller=new AbortController()
 modelJob=controller;run.disabled=true;cancel.hidden=false;field.disabled=true
 let timeout=false
 const timer=setTimeout(()=>{timeout=true;controller.abort()},engine==='web'?600000:65000)
 const messages=[{role:'system',content:modelInstructions[task]},{role:'user',content:input}]
 status.textContent='正在解析…'
 try{
  let raw
  if(engine==='web'){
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
    localWorker.postMessage({messages})
   })
  }else{
   const local=engine==='ollama'
   const res=await fetch(local?'http://127.0.0.1:11434/api/chat':endpoint,{
    method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:controller.signal,
    headers:{'Content-Type':'application/json',...(!local?{'Authorization':'Bearer '+credential}:{})},
    body:JSON.stringify(local?{model:'qwen3:1.7b',messages,think:false,stream:false,format:'json',options:{temperature:0,num_predict:450}}:{task,input})
   })
   if(!res.ok)throw Error('HTTP '+res.status)
   const data=await res.json()
   raw=local?data.message?.content:data.answer
  }
  if(field!==$(id+'Engine')||controller.signal.aborted)throw Error('已取消')
  return parseModelReply(raw)
 }catch(e){
  if(controller.signal.aborted)throw Error(timeout?'解析超时，请改用快速识别。':'已取消，未应用任何建议。')
  if(engine==='web'||e.message.startsWith('无法识别模型'))throw e
  throw Error((engine==='ollama'?'未能获得本机模型回复，请检查 Ollama 服务、模型和来源权限。':'未能获得代理回复，请检查代理地址、访问码和服务额度。')+'也可改用快速识别。')
 }finally{
  clearTimeout(timer);controller.signal.onabort=null
  if(modelJob===controller)modelJob=null
  run.disabled=false;cancel.hidden=true;field.disabled=false
 }
}
function engineButtons(id,label,action){
 return '<div class="row"><button id="'+id+'Run" class="pri" onclick="'+action+'">'+label+'</button><button id="'+id+'Cancel" hidden onclick="stopModel()">停止解析</button><span role="status" class="engineStatus" id="'+id+'Status"></span></div>'
}
