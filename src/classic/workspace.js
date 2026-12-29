let saveTimer
function scheduleNote(){dirty=true;statusText("正在编辑…");clearTimeout(saveTimer);const b=book;saveTimer=setTimeout(()=>{saveTimer=null;if(book===b)persist()},450)}
let book=null,books=[],saved='未打开项目',db,writing=Promise.resolve(),dirty=false,pending=null
const fresh=()=>({label:'第 1 轮',goal:'',finding:'',next:'',files:[],chart:{},source:'',h:[],rows:[],roles:[],units:[],limit:'',cls:false})
const current=()=>book?.rounds[book.active]
function pack(){
 if(!current())return
 Object.assign(current(),{source,h,rows,roles,units,cls,limit,validation:result?{results:result.results,folds:result.folds,value:result.value,baseline:result.baseline}:null})
}
function statusText(s){saved=s;if($('saveState'))$('saveState').textContent=s}
function dbOp(mode,fn){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('projects',mode),req=fn(tx.objectStore('projects'))
  tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error||Error('写入冲突'))
 })
}
const isWeChat=typeof navigator!=='undefined'&&/MicroMessenger/i.test(navigator.userAgent)
const onlineSite=typeof location!=='undefined'&&/^https?:$/.test(location.protocol)
async function copySite(){
 const field=$('siteURL')
 field.value=onlineSite?location.origin+location.pathname:'https://chenyihan24.github.io/Digital-Lab/'
 try{
  await navigator.clipboard.writeText(field.value)
  toast('已复制平台地址，不含实验数据')
 }catch{
  field.hidden=false;field.focus();field.select()
  toast('请长按选中的网址复制')
 }
}
function projectId(){
 if(typeof crypto.randomUUID==='function')return crypto.randomUUID()
 return Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
}
async function initLab(){
 $('edition').textContent='v0.6.0 / '+(onlineSite?'网页版':'离线版')
 $('wechat').hidden=!isWeChat
 const dlg=$('preview')
 if(!dlg.showModal){
  dlg.showModal=()=>dlg.setAttribute('open','')
  dlg.close=()=>dlg.removeAttribute('open')
 }
 let timeout,expired=false
 try{
  // A suspended WebView may never finish opening IndexedDB. Do not
  // let a late result replace work started in temporary mode.
  const load=async()=>{
   const connection=await new Promise((resolve,reject)=>{
   const req=indexedDB.open('digital-lab-v3',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('projects',{keyPath:'id'})
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
   req.onblocked=()=>statusText('请关闭其他已打开的工作台')
   })
   if(expired){connection.close();return []}
   db=connection
   return dbOp('readonly',s=>s.getAll())
  }
  const data=await Promise.race([load(),new Promise((_,reject)=>{
   timeout=setTimeout(()=>reject(Error('本机存储响应超时')),8000)
  })])
  books=data.sort((a,b)=>b.updated-a.updated)
 }catch{
  expired=true
  if(db)db.close()
  db=null
  statusText('临时模式，无法自动保存，请导出备份')
 }finally{clearTimeout(timeout)}
 go(0)
}
function persist(){
 if(!book)return
 pack()
 let b=book
 b.updated=Math.max(Date.now(),(b.updated||0)+1)
 dirty=true
 const stamp=b.updated
 statusText('正在保存…')
 writing=writing.then(async()=>{
  if(!db)throw Error()
  await dbOp('readwrite',s=>{
   const r=s.get(b.id)
   r.onsuccess=()=>{
    if(r.result&&r.result.rev!==b.rev){s.transaction.abort();return}
    s.put({...b,rev:b.rev+1})
   }
   return r
  })
  b.rev++
  if(book===b&&stamp===b.updated){dirty=false;statusText('已保存到本机')}
 }).catch(()=>{if(book===b){dirty=true;statusText('保存失败或版本冲突，请立即备份')}})
}
function flushNotes(){
 if(saveTimer&&dirty&&book){clearTimeout(saveTimer);saveTimer=null;persist()}
}
window.addEventListener('pagehide',flushNotes)
document.addEventListener?.('visibilitychange',()=>{if(document.hidden)flushNotes()})
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}})
function enter(b,i=b.active,dest){
 pack();pending=null;book=b;b.active=i;profile=b.profile;project=profile.name
 stage=0;draft=null;confirmed=false;invalidate()
 ;({source,h,rows,roles,units,cls,limit}=current())
 cls=profile.mode==='train'?cls:false
 if(current().validation&&profile.mode==='train'){
  try{let q=check();if(q.issues.length===1&&q.issues[0].startsWith('请确认'))result=validate(q.data,cls)}catch{}
 }
 statusText(db?'本机项目':'仅在本页，请备份')
 go(dest??(rows.length?3:2))
}
function newBook(p,rounds=[{...fresh(),cls:p.target==='cls'}],i=0,dest){
 studyNote=""
 const b={id:projectId(),profile:JSON.parse(JSON.stringify(p)),rounds,active:i,rev:0}
 books.unshift(b);enter(b,i,dest);persist()
}
function newRound(){
 let label=prompt('新一轮名称。将保留当前轮次的记录和文件。','第 '+(book.rounds.length+1)+' 轮')?.trim()
 if(!label)return
 if(book.rounds.some(r=>r.label===label))return toast('轮次名称已存在')
 book.rounds.push({...fresh(),cls,label,goal:current().next})
 enter(book,book.rounds.length-1,3);persist()
}
function noteField(k,n){
 return '<label>'+n+'<textarea rows="2" oninput="current().'+k+'=this.value;scheduleNote()" onchange="clearTimeout(saveTimer);persist()">'+esc(current()[k])+'</textarea></label>'
}
function timeline(){
 return card('实验时间线',row(book.rounds.map((r,i)=>button(esc(r.label)+' · '+r.rows.length,'enter(book,'+i+',0);persist()',i===book.active)).join('')+button('＋ 新一轮','newRound()'))+
 '<div class="form">'+noteField('goal','本轮问题')+noteField('finding','观察与结论（包括失败）')+noteField('next','下一步计划')+'</div>'+
 row(button('备份全项目','backup()')+button('复制为空白项目','cloneProject(book)')+button('分享模板','shareDesign(book)')))
}
function cloneProject(b){
 let name=prompt('副本名称 · 仅复制配置，不带数据、文件和实验笔记',b.profile.name+' · 副本')?.trim()
 if(name)newBook({...b.profile,name})
}
function backup(){
 pack();saveFile(project+'.dlab.json',JSON.stringify({format:'DL3',profile,rounds:book.rounds,active:book.active}))
}
function shareDesign(b){
 const p={...validProfile(b.profile),name:'共享模板',question:'请填写自己的研究问题',count:''}
 let dlg=$('preview')
 const fields=layout(p).head.map(esc).join('、')
 dlg.innerHTML='<h2>核对共享模板</h2>'+note('只分享实验设计。保留条件数和重复设置，移除原项目名称、问题、数据、附件和笔记。')+
 '<h3>'+esc(modes[p.mode])+'</h3><p>保留字段　'+fields+'</p>'+
 (p.mode==='plan'?'<h3>因素水平</h3><pre>'+esc(p.levels)+'</pre>':'')+
 '<p>请先核对字段、因素水平和配置中是否含有敏感信息。</p><details><summary>查看完整配置</summary><pre id="sharedConfig">'+esc(JSON.stringify(p,null,2))+'</pre></details>'+
 row(button('取消',"$('preview').close()")+button('下载模板','exportDesign()',true))
 dlg.showModal()
}
function exportDesign(){
 saveFile('DigitalLab.template.json',JSON.stringify({format:'DL3-template',profile:JSON.parse($('sharedConfig').textContent)}));$('preview').close()
}
function validProfile(p){
 if(!p||typeof p.mode!=='string'||typeof p.kind!=='string'||!Object.prototype.hasOwnProperty.call(modes,p.mode)||!Object.prototype.hasOwnProperty.call(kinds,p.kind))throw Error('项目类型不支持')
 let out=initial(p.mode,p.kind)
 for(let k of [...Object.keys(out),'structure','subject','axis','schema','mapping','savedHead']){
  if(p[k]!==undefined){if(typeof p[k]!=='string')throw Error('配置损坏');out[k]=p[k]}
 }
 if(out.schema||out.savedHead){
  const cols=JSON.parse(out.schema||out.savedHead),mapped=JSON.parse(out.mapping)
  if(!Array.isArray(cols)||cols.some(c=>typeof c!=='string')||cols.length>80)throw Error('字段格式错误')
  const valid=out.mode==='train'?['id','g','x','y','-']:['id','subject','group','time','measure','-']
  if(!Array.isArray(mapped)||mapped.length!==cols.length||mapped.some(v=>!valid.includes(v)))throw Error('字段映射错误')
 }
 layout(out);return out
}
function validateBackup(x){
 if(x.format!=='DL3'||!Array.isArray(x.rounds)||!Number.isInteger(x.active)||!x.rounds[x.active])throw Error('备份格式错误')
 let profile=validProfile(x.profile)
 let rounds=x.rounds.map((r,i)=>{
  if(r.selection!==undefined){
   if(profile.mode!=='plan'||!i||!Array.isArray(r.selection)||!r.selection.length||r.selection.length>30||r.selection.some(a=>!Array.isArray(a)||a.some(v=>typeof v!=='string')))throw Error('轮次方案无效')
   layout({...profile,iteration:String(i+1),selection:r.selection,budget:String(r.selection.length)})
  }
  if(!['label','goal','finding','next','source','limit'].every(k=>typeof r[k]==='string')||!['h','rows','units','roles','files'].every(k=>Array.isArray(r[k]))||r.h.length!==r.roles.length||r.h.length!==r.units.length||[...r.h,...r.roles,...r.units].some(v=>typeof v!=='string'))throw Error('轮次数据不完整')
  if(r.rows.length){
   if(r.rows.some(a=>!Array.isArray(a)||a.length!==r.h.length||a.some(v=>typeof v!=='string')))throw Error('记录格式错误')
   normalize([r.h,...r.rows])
  }else if(r.h.length)throw Error('缺少数据行')
  for(const f of r.files)if(typeof f.name!=='string'||typeof f.sample!=='string'||typeof f.data!=='string'||!/^data:[^,]*;base64,/.test(f.data))throw Error('附件不完整')
  const chart={}
  for(let k of ['metric','style','color','title','x','y','order'])if(typeof r.chart?.[k]==='string')chart[k]=r.chart[k]
  return {...r,cls:!!r.cls,chart}
 })
 return {profile,rounds,active:x.active}
}
async function recover(f){
 if(!f)return
 try{
  let x=JSON.parse((await f.text()).replace(/^\uFEFF/,''))
  if(x.format==='DL3-template'){
   draft=validProfile(x.profile);stage=2;go(0);return
  }
  let a=validateBackup(x)
  a.profile.name+=' · 恢复';newBook(a.profile,a.rounds,a.active,0)
 }catch(e){toast('未导入，现有项目保持不变。'+e.message)}
}
function hub(){
 return card('我的项目',row(button('新建项目','profileChoice()',true)+button('一句话建项目','openAssistant()')+button('直接导入数据','directStart()')+button('体验示例','example()')+'<label class="file">导入模板或恢复备份<input type="file" accept=".json" onchange="recover(this.files[0]);this.value=\'\'"></label>')+
 note('仅保存在这个浏览器。换设备前请备份全项目，备份含原始文件且未加密。给同学复用时请选「分享模板」。')+
 (books.length?table(['项目','任务','轮次','操作'],books.map((b,i)=>[esc(b.profile.name),modes[b.profile.mode],b.rounds.length,row(button('打开','enter(books['+i+'],undefined,0)',true)+button('复制','cloneProject(books['+i+'])')+button('分享模板','shareDesign(books['+i+'])')+button('删除','deleteBook('+i+')'))])):'<p>暂无项目。可从已有 Excel 开始。</p>'))+
 (list().length?card('旧版快照 · 原件保留',table(['项目','操作'],list().map((a,i)=>[esc(a.project),button('读取副本','legacy('+i+')')]))):'')
}
function legacy(i){
 let a=list()[i]
 if(!a)return
 if(!a.profile){pack();restore(i);return}
 newBook(validProfile(a.profile),[{...fresh(),...a,limit:String(a.limit||'')}])
}
async function deleteBook(i){
 let b=books[i]
 if(!confirm('删除本机项目「'+b.profile.name+'」及全部附件？请先备份。'))return
 await writing
 try{if(db)await dbOp('readwrite',s=>s.delete(b.id))}catch{return toast('删除失败')}
 books=books.filter(x=>x!==b)
 if(book===b){book=profile=null;project='新建项目';rows=[];h=[];roles=[];units=[];source='';invalidate();dirty=false;statusText('未打开项目')}
 go(1)
}
function attachments(){
 let j=col('id'),a=current().files
 return card('关联原始文件', '<p>文件保存在本机，随完整备份导出。每个文件最多 25 MB，可多选。</p>'+row('<select id="sampleRef"><option value="">当前轮次</option>'+(j<0?'':[...new Set(rows.map(r=>r[j]).filter(Boolean))].map(x=>'<option>'+esc(x)+'</option>').join(''))+'</select><input type="file" multiple onchange="attachFiles(this.files)">')+
 (a.length?table(['文件','关联对象','操作'],a.map((f,i)=>[esc(f.name),esc(f.sample||current().label),button('取回','retrieve('+i+')')+button('移除','detach('+i+')')])):''))
}
function asData(file){
 return new Promise((resolve,reject)=>{let reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('文件读取失败'));reader.readAsDataURL(file)})
}
async function attachFiles(files){
 let r=current(),sample=$('sampleRef').value
 try{
  const items=[]
  for(let f of files){
   if(f.size>25*1024*1024)throw Error('文件超过 25 MB，请选择较小文件')
   items.push({name:f.name,sample,data:await asData(f)})
  }
  if(r!==current())return toast('已切换轮次，请重新选择')
  r.files.push(...items);persist();go(3)
 }catch(e){toast(e.message)}
}
function retrieve(i){
 let f=current().files[i],a=document.createElement('a')
 a.href='data:application/octet-stream;base64,'+f.data.split(',')[1];a.download=f.name;a.click()
}
function detach(i){if(confirm('移除此附件？')){current().files.splice(i,1);persist();go(3)}}
