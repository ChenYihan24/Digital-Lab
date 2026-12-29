function readFCS(buf){
 const view=new DataView(buf),text=(a,b)=>new TextDecoder('latin1').decode(new Uint8Array(buf,a,b-a+1))
 if(buf.byteLength<58||!/^FCS[23]\./.test(text(0,5)))fail('不是支持的 FCS 2/3 文件')
 const start=+text(10,17),end=+text(18,25)
 if(start<58||end<=start||end>=buf.byteLength)fail('FCS 文本区无效')
 const s=text(start,end),d=s[0],parts=[];let v=''
 for(let i=1;i<s.length;i++)if(s[i]!==d)v+=s[i];else if(s[i+1]===d){v+=d;i++}else{parts.push(v);v=''}
 if(v)parts.push(v)
 const m=new Map();for(let i=0;i<parts.length;i+=2)m.set(parts[i].toUpperCase(),parts[i+1]||'')
 const get=k=>m.get('$'+k),n=integer(get('TOT'),1e8,'事件数'),p=integer(get('PAR'),256,'通道数')
 const type=get('DATATYPE'),little=/^1,2/.test(get('BYTEORD')),a=+text(26,33)||+get('BEGINDATA')
 if(!['F','D','I'].includes(type)||get('MODE')!=='L'||!little&&!/^(2,1|4,3,2,1|8,7,6,5,4,3,2,1)$/.test(get('BYTEORD'))||+get('NEXTDATA')>0)fail('仅支持单数据集、标准字节序的列表模式 FCS')
 let stride=0
 const channels=Array.from({length:p},(_,i)=>{
  const size=+get('P'+(i+1)+'B')/8,offset=stride;stride+=size
  if(type==='F'?size!==4:type==='D'?size!==8:![1,2,3,4].includes(size))fail('不支持此通道位宽')
  return {name:get('P'+(i+1)+'N')||'P'+(i+1),size,offset,lo:Infinity,hi:-Infinity,sum:0,count:0,hist:Array(24).fill(0)}
 })
 if(!Number.isSafeInteger(a)||a<=end||a+n*stride>buf.byteLength||n*p>3e7)fail('FCS 记录不完整或超过 3000 万个数值')
 for(let pass=0;pass<2;pass++)for(let i=0;i<n;i++)for(const ch of channels){
  const j=a+i*stride+ch.offset
  let x=type==='F'?view.getFloat32(j,little):type==='D'?view.getFloat64(j,little):0
  if(type==='I')for(let k=0;k<ch.size;k++)x=x*256+view.getUint8(j+(little?ch.size-1-k:k))
  if(!Number.isFinite(x))continue
  if(!pass){ch.sum+=x;ch.count++;ch.lo=Math.min(ch.lo,x);ch.hi=Math.max(ch.hi,x)}
  else ch.hist[Math.min(23,Math.floor((x-ch.lo)/(ch.hi-ch.lo||1)*24))]++
 }
 const features=[['事件数',n]]
 channels.forEach((c,i)=>{if(c.count)features.push([(i+1)+' · '+c.name+' 均值',c.sum/c.count])})
 return {features,channels}
}
function imageStats(bytes,w,h,t){
 let area=0,sum=0,texture=0,perim=0,links=0
 const g=new Uint8Array(w*h)
 for(let i=0;i<g.length;i++){
  const v=g[i]=Math.round(.299*bytes[4*i]+.587*bytes[4*i+1]+.114*bytes[4*i+2])
  sum+=v
  if(v>=t){area++;perim+=4;if(i%w&&g[i-1]>=t)perim-=2;if(i>=w&&g[i-w]>=t)perim-=2}
  if(i%w){texture+=Math.abs(v-g[i-1]);links++}
 }
 return [['平均灰度',sum/g.length],['亮区面积 (px²)',area],['亮区占比 (%)',100*area/g.length],['亮区总周长 (px)',perim],['水平邻域灰度差',texture/(links||1)]]
}
const asUrl=f=>new Promise((ok,no)=>{const q=new FileReader();q.onload=()=>ok(q.result);q.onerror=()=>no(Error('读取失败'));q.readAsDataURL(f)})
const localRefs=new Map()
function filesStart(i){
 attachmentQueue={p:P,r:R,i,items:[]}
 modal('关联文件 · 第 '+R.no+' 轮',form(label('选择文件类型',sel('fileKind',['图像','FCS','其他附件','自动识别'],'自动识别'))+label('存储方式',sel('storage',[['embed','项目内保存 · 每个 ≤25 MB'],['link','本地文件引用 · 重开时重新关联']]))+label('文件名中样本编号的前缀',input('before','','选填，如 run_'))+label('图像亮区阈值（0–255）',input('threshold',128,'','number')))+
 note('支持 PNG、JPEG、WebP、BMP 和 FCS。按文件名或上级文件夹中的样本编号匹配。文件夹模式会读取所选目录，请核对清单。')+
 label('选择一个或多个文件','<input type="file" multiple onchange="guard(()=>matchFiles(this.files))">')+label('选择本地项目文件夹','<input type="file" multiple webkitdirectory onchange="guard(()=>matchFiles(this.files,true))">')+'<div id="fileReview"></div>')
}
function matchFiles(list,folder=false){
 const q=attachmentQueue,prefix=val('before'),filter=val('fileKind')
 if(folder)$('storage').value='link'
 q.items=Array.from(list).map(f=>{
  const path=f.webkitRelativePath||f.name,stem=path.replace(/\.[^.]+$/,'')
  const kind=/\.fcs$/i.test(path)?'FCS':/\.(png|jpe?g|webp|bmp)$/i.test(path)?'图像':'其他附件'
  const match=q.i!==undefined?[R.rows[q.i]]:R.rows.filter(a=>{
   const key=prefix+a.id,at=stem.indexOf(key)
   return at>=0&&(!at||/[_\s./-]/.test(stem[at-1]))&&!/[a-z0-9]/i.test(stem[at+key.length]||' ')
  })
  return {f,path,kind,match}
 }).filter(o=>filter==='自动识别'||o.kind===filter)
 if(!q.items.length)fail('未找到对应格式的文件')
 if(q.items.length>500)fail('单批最多 500 个文件，请分批选择')
 const ids=R.rows.map(a=>a.id)
 $('fileReview').innerHTML=`<datalist id="matchIds">${ids.map(t=>'<option value="'+esc(t)+'"></option>').join('')}</datalist>`+
 table(['导入','文件','匹配状态','样本编号 · 留空关联本轮'],q.items.map(({path,match},i)=>[`<input type="checkbox" id="take${i}" ${match.length===1?'checked':''}>`,esc(path),badge(['未匹配','已匹配'][match.length]||'冲突',match.length!==1?'wait':''),input('match'+i,match.length===1?match[0].id:'','','text','list="matchIds"')]))+btn('确认关联并提取','guard(attachV)','pri')+'<span id="scanStatus"></span>'
}
async function parseRaw(f,kind,t){
 if(kind==='FCS')return readFCS(await f.arrayBuffer())
 if(kind!=='图像')return {}
 const img=await createImageBitmap(f),w=img.width,h=img.height
 if(w*h>20e6){img.close();fail('超过 2000 万像素')}
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);img.close()
 const features=imageStats(ctx.getImageData(0,0,w,h).data,w,h,t)
 const k=Math.min(1,380/w,260/h),small=document.createElement('canvas');small.width=Math.max(1,w*k);small.height=Math.max(1,h*k)
 small.getContext('2d').drawImage(canvas,0,0,small.width,small.height)
 return {features,thumb:small.toDataURL('image/jpeg',.8),w,h,t}
}
async function attachV(){
 const q=attachmentQueue,link=val('storage')==='link',t=num(val('threshold'))
 if(q.busy)return
 if(!Number.isInteger(t)||t<0||t>255)fail('请填写 0–255 的整数阈值')
 const tasks=q.items.flatMap((o,i)=>$('take'+i).checked?[{...o,id:val('match'+i)}]:[])
 if(!tasks.length||tasks.some(o=>o.id&&!R.rows.some(a=>a.id===o.id)))fail('请勾选文件并核对样本编号')
 if(!link&&tasks.some(o=>o.f.size>25*1024*1024))fail('大文件请选择本地文件引用')
 q.busy=true
 try{
  const out=[]
  for(const {f,path,id,kind} of tasks){
   if(q!==attachmentQueue||!$('scanStatus')||R!==q.r)return
   $('scanStatus').textContent='　正在读取 '+(out.length+1)+' / '+tasks.length
   let meta={}
   try{meta=await parseRaw(f,kind,t)}catch(e){meta.error=e.message||'无法解析'}
   const key=uid();if(link)localRefs.set(key,f)
   out.push({id,kind,name:f.name,path,key,size:f.size,stamp:f.lastModified,data:link?'':await asUrl(f),...meta})
  }
  if(q!==attachmentQueue||R!==q.r||!$('modal').open)return
  snapshot('关联文件');R.files.push(...out);persistV();attachmentQueue=null;goV('records');toast('已关联 '+out.length+' 个文件，解析异常 '+out.filter(o=>o.error).length+' 个')
 }finally{q.busy=false}
}
function fileListV(r=R,id){
 const files=r.files.flatMap((f,i)=>id===undefined||f.id===id?[[f,i]]:[])
 if(!files.length)return ''
 return '<h3>原始文件 · '+files.length+'</h3>'+table(['文件','关联','类型','操作'],files.map(([f,i])=>[esc(f.name),esc(f.id||'本轮'),esc(f.kind)+(f.error?' · 解析异常':''),btn('查看',`showRaw(${r.no},${i})`,'text')]))+(id===undefined&&r.files.some(f=>f.features)?btn('将文件特征汇总到指标','assignFeature()'):'')
}
function showRaw(no,i){
 const f=P.rounds.find(r=>r.no===no).files[i]
 modal(f.name,(f.error?note(f.error,true):'')+(f.thumb&&/^data:image\/jpeg;base64,/.test(f.thumb)?`<img src="${esc(f.thumb)}" alt="预览"><p>${esc(f.w)} × ${esc(f.h)} px · 8 位显示灰度 · 阈值 ${esc(f.t)}，亮区按像素统计。</p>`:'')+
 (f.features?table(['特征','数值'],f.features.map(([t,v])=>[esc(t),fmt(v)])):'')+
 (f.channels?note('原始通道值，未做补偿、变换或圈门。直方图各自按通道范围分箱。')+table(['通道','范围','事件分布'],f.channels.map(c=>[esc(c.name),fmt(c.lo)+' – '+fmt(c.hi),'<div class="hist">'+c.hist.map(v=>'<i style="height:'+Math.round(44*v/Math.max(1,...c.hist))+'px"></i>').join('')+'</div>'])):'')+
 (f.data||localRefs.has(f.key)?btn('取回原文件',`rawDownload(${no},${i})`):note('本地引用 · 在项目设置中重新关联文件夹'))+note(f.path||f.name))
}
function rawDownload(no,i){
 const f=P.rounds.find(r=>r.no===no).files[i]
 if(localRefs.has(f.key))return saveFile(f.name,localRefs.get(f.key))
 const a=document.createElement('a');a.download=f.name;a.href='data:application/octet-stream;base64,'+f.data.split(',')[1];a.click()
}
function assignFeature(){
 if(!P.y.length)return toast('请先定义输出指标')
 modal('按样本汇总文件',label('文件特征',sel('feat',unique(R.files.flatMap(f=>(f.features||[]).map(m=>m[0])))))+label('写入指标',sel('featureY',P.y.map((f,i)=>[i,titleV(f)])))+note('同一样本的匹配文件取均值，覆盖对应指标。无匹配文件的样本保留原值。')+btn('写入样本均值','guard(applyFeature)','pri'))
}
function applyFeature(){
 const key=val('feat'),j=+val('featureY'),out=R.rows.flatMap(a=>{
  const fs=R.files.filter(f=>f.id===a.id).map(f=>f.features?.find(m=>m[0]===key)?.[1]).filter(Number.isFinite)
  return fs.length?[[a,avg(fs)]]:[]
 })
 if(!out.length)fail('没有匹配该特征的样本')
 snapshot('提取 '+key);out.forEach(([a,v])=>a.y[j]=String(v));changed();goV('records')
}
function reconnect(list){
 let n=0
 for(const f of P.rounds.flatMap(r=>r.files).filter(f=>!f.data)){
  const match=Array.from(list).filter(t=>t.name===f.name&&t.size===f.size&&t.lastModified===f.stamp)
  if(match.length===1){localRefs.set(f.key,match[0]);n++}
 }
 toast('已重新关联 '+n+' 个本地文件')
}
