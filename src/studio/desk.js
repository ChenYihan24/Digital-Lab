const $=id=>document.getElementById(id),esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const val=id=>$(id)?.value?.trim()??'',num=x=>x==null||String(x).trim()===''?NaN:Number(x),finite=x=>Number.isFinite(num(x)),fmt=x=>finite(x)?String(+num(x).toPrecision(5)):'—',avg=a=>a.reduce((s,v)=>s+v,0)/a.length,dev=a=>a.length>1?Math.sqrt(a.reduce((s,v)=>s+(v-avg(a))**2,0)/(a.length-1)):NaN
const uid=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),clone=o=>JSON.parse(JSON.stringify(o)),unique=a=>[...new Set(a)],dateOf=t=>new Date(t).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})
const csv=a=>a.map(r=>r.map(v=>'"'+(typeof v==='string'&&/^\s*[=+@-]/.test(v)&&!finite(v)?"'":'')+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')
function saveFile(name,data){const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(data instanceof Blob?data:new Blob(['\ufeff',data],{type:'text/plain;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
const glyphs={home:'M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z',overview:'M3 3H21V21H3ZM3 10H21M10 10V21',design:'M4 7H10M14 7H20M4 17H13M17 17H20M10 4V10H14V4ZM13 14V20H17V14Z',records:'M3 4H21V20H3ZM3 9H21M3 14H21M9 9V20M15 9V20',stats:'M3 3V21H21M8 16V11M13 16V5M18 16V8',predict:'M3 19L10 11L14 15L21 5M15 5H21V11',next:'M12 2V6M12 18V22M2 12H6M18 12H22M20 12A8 8 0 1 0 4 12A8 8 0 1 0 20 12M14 12A2 2 0 1 0 10 12A2 2 0 1 0 14 12',report:'M5 2H15L20 7V22H5ZM14 2V8H20M9 12H16M9 16H16',settings:'M5 5H19V19H5ZM9 2V5M15 2V5M9 19V22M15 19V22M2 9H5M2 15H5M19 9H22M19 15H22M9 9H15V15H9Z',plus:'M12 4V20M4 12H20',upload:'M12 16V3M6 9L12 3L18 9M4 15V21H20V15',down:'M12 3V16M6 10L12 16L18 10M4 16V21H20V16',arrow:'M4 12H20M14 6L20 12L14 18',logo:'M12 1L22 7V17L12 23L2 17V7ZM9 6H15M10 6V11L6 17H18L14 11V6M9 14H15'}
const icon=k=>`<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="${glyphs[k]}"/></svg>`
const btn=(t,a,c='',i='')=>`<button type="button" class="${c}" onclick="${esc(a)}">${i?icon(i):''}${esc(t)}</button>`
const row=s=>'<div class="row">'+s+'</div>',box=(t,s,e='')=>`<section><div class="line"><h2>${esc(t)}</h2>${e}</div>${s}</section>`
const line=(t,e='',d='')=>`<div class="line head"><div><h1>${esc(t)}</h1><p>${esc(d)}</p></div>${row(e)}</div>`
const input=(id,v='',h='',t='text',a='')=>`<input id="${id}" type="${t}" value="${esc(v)}" placeholder="${esc(h)}" ${a}>`
const sel=(id,list,v,act='',attr='')=>`<select id="${id}" onchange="${esc(act)}" ${attr}>${list.map(it=>{let [k,t]=Array.isArray(it)?it:[it,it];return `<option value="${esc(k)}" ${String(k)===String(v)?'selected':''}>${esc(t)}</option>`}).join('')}</select>`
const label=(t,s)=>`<label>${esc(t)}${s}</label>`,form=s=>'<div class="form">'+s+'</div>',note=(msg,w=false)=>`<p class="note ${w?'warn':''}">${esc(msg)}</p>`
const more=(t,s,open=false)=>`<details ${open?'open':''}><summary>${esc(t)}</summary>${s}</details>`
const table=(head,list,c='')=>`<div class="scroll ${c}"><table><thead><tr>${head.map(v=>'<th>'+esc(v)+'</th>').join('')}</tr></thead><tbody>${list.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`
const badge=(s,k='')=>`<span class="tag ${k}">${esc(s)}</span>`
let noticeTimer
function toast(s){const t=$('modal').open?$('alertBox'):$('notice');if(!t)return;t.textContent=s;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>t.textContent='',5500)}
function modal(t,s){$('modal').className='';$('modal').innerHTML=`<div class="line"><h2>${esc(t)}</h2>${btn('关闭','closePop()','text')}</div>${s}<div id="alertBox" role="alert"></div>`;if(!$('modal').open)$('modal').showModal()}
function closePop(){$('modal').close();$('modal').innerHTML='';$('modal').className=''}
function fail(msg){throw Error(msg)}
function guard(f){try{const r=f();if(r?.catch)r.catch(e=>toast(e.message))}catch(e){toast(e.message)}}
const tabs={overview:'项目概览',design:'实验设计',records:'实验记录',stats:'数据分析',predict:'模型预测',next:'下一轮推荐',report:'项目报告',settings:'项目设置'}
let database,projects=[],oldBooks=[],P=null,R=null,route='home',saveChain=Promise.resolve(),savedState='',draftV,stepV=0,screenId=0
const emptyRound=n=>({no:n,rows:[],files:[],note:'',plan:[],reviewed:false})
const blank=()=>({id:uid(),name:'',purpose:'',description:'',x:[],y:[],repeat:1,reads:1,types:['数值'],exclude:'',control:'',rounds:[emptyRound(1)],history:[],models:[],rev:0,updated:Date.now()})
const allRows=(p=P)=>p.rounds.flatMap(r=>r.rows),complete=a=>!a.fail&&a.y.length&&a.y.every(finite),validRows=(p=P)=>allRows(p).filter(a=>!a.fail&&a.y.some(finite))
function openDB(name,old=false){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(name)
  req.onupgradeneeded=()=>{if(old){req.transaction.abort();return}req.result.createObjectStore('projects',{keyPath:'id'})}
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('数据库被占用'))
 })
}
function getProjects(db){return new Promise((resolve,reject)=>{const req=db.transaction('projects').objectStore('projects').getAll();req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
function setSave(s){savedState=s;if($('saved'))$('saved').textContent=s}
async function launchStudio(){
 try{database=await openDB('digital-lab-v1-studio');projects=await getProjects(database)}catch{database=null}
 try{const old=await openDB('digital-lab-v3',true);oldBooks=await getProjects(old);old.close()}catch{}
 savedState=database?'保存在此浏览器':'临时模式 · 请导出备份'
 home()
}
function persistV(p=P){
 p.updated=Date.now()
 if(!database){setSave('未持久化 · 请导出备份');return}
 setSave('正在保存…')
 saveChain=saveChain.then(()=>new Promise((resolve,reject)=>{
  const tx=database.transaction('projects','readwrite'),store=tx.objectStore('projects'),q=store.get(p.id)
  q.onsuccess=()=>{if((q.result?.rev||0)!==p.rev){tx.abort();return}store.put({...p,rev:p.rev+1})}
  tx.oncomplete=()=>{p.rev++;if(P===p)setSave('已保存到本机');resolve()}
  tx.onabort=()=>reject(Error('存储不足或版本冲突，请立即导出备份'))
 })).catch(e=>{setSave('保存失败 · 请备份');toast(e.message)})
}
function snapshot(reason){
 const {history,...data}=P
 history.unshift({time:Date.now(),reason,data:clone(data)})
 history.length=Math.min(history.length,6)
}
function changed(r=R){r.reviewed=false;P.proposal=null;trained=null;persistV()}
function openProject(i,to='overview',n){
 P=projects[i];R=P.rounds.find(r=>r.no===(n||P.active))||P.rounds.at(-1)
 resetViews();goV(to)
}
function register(p,to='overview'){p.id=uid();p.rev=0;projects.unshift(p);openProject(0,to);persistV()}
function switchRound(n){R=P.rounds.find(r=>r.no===+n);P.active=R.no;resetViews();persistV();goV(route)}
function home(){P=R=null;projects.sort((a,b)=>b.updated-a.updated);resetViews();goV('home')}
function goV(k,keep=false){
 if($('modal').open)closePop()
 if(k!==route)releaseEngine()
 route=k;screenId++
 const rail=btn('项目中心','home()',!P?'on':'','home')+(P?'<small>项目工作区</small>'+Object.keys(tabs).map(t=>btn(tabs[t],"goV('"+t+"')",k===t?'on':'',t)).join(''):'<small>开始工作</small>'+btn('新建项目','wizard()','','plus')+btn('导入历史项目','historyImport()','','upload')+btn('快速分析数据','sheetStart(true)','','stats'))
 $('rail').innerHTML=`<div class="brand">${icon('logo')}Digital Lab</div><nav>${rail}</nav><footer>科研工作站　v1.0<br>本地数据 · 浏览器计算</footer>`
 $('bar').innerHTML=(P?sel('workspace',projects.map((p,i)=>[i,p.name]),projects.indexOf(P),'openProject(+this.value)','aria-label="切换项目"')+sel('roundSel',P.rounds.map(r=>[r.no,'第 '+r.no+' 轮']),R.no,'switchRound(this.value)','aria-label="切换轮次"'):'<b>Digital Lab　/　'+(k==='wizard'?'新建项目':'我的工作空间')+'</b>')+`<span id="saved">${esc(savedState)}</span>${btn('使用帮助','helpV()','text')}`
 try{$('screen').innerHTML=({home:centerV,wizard:wizardView,overview:overviewV,design:designView,records:recordsView,stats:statsView,predict:predictView,next:optView,report:reportView,settings:settingsView})[k]()}catch(e){$('screen').innerHTML=note(e.message,true)+btn('返回项目中心','home()')}
 if(!keep)window.scrollTo(0,0)
 if(innerWidth<=960)document.querySelector('nav .on')?.scrollIntoView?.({block:'nearest',inline:'nearest'})
}
function helpV(){modal('如何开始','<ol><li>创建项目，定义可控制的因素和需要测量的指标。已有数据可从「导入历史项目」直接开始。</li><li>在「下一轮推荐」生成方案，确认后在「实验记录」填写数值，或关联图像与 FCS。</li><li>核对分组和缺失值，查看统计图。在「模型预测」选择轮次并验证，再尝试新配方。</li><li>确认下一轮建议后，预测值将随方案保留，回填结果即可查看偏差。</li></ol>'+note('数据只在当前浏览器保存。切换设备、浏览器或网址之前，请在项目设置中导出备份。'))}
function actionFor(p,r){
 if(!p.x.length||!p.y.length)return ['完善实验设计','design']
 if(p.proposal)return ['确认第 '+p.proposal.no+' 轮方案','next']
 if(!r.rows.length)return validRows(p).length?['生成下一轮方案','next']:['生成首轮方案','next']
 if(r.rows.some(a=>!a.fail&&!complete(a)))return ['录入第 '+r.no+' 轮结果','records']
 if(r.rows.every(a=>a.fail))return ['复核失败记录','records']
 if(!r.reviewed)return ['分析第 '+r.no+' 轮数据','stats']
 return ['生成第 '+(p.rounds.at(-1).no+1)+' 轮方案','next']
}
function centerV(){
 const actions=btn('新建项目','wizard()','pri','plus')+btn('导入历史项目','historyImport()','','upload')+btn('快速分析数据','sheetStart(true)','','stats')
 return line('项目中心',actions,'查看实验进度，继续最近的工作。')+
 box('我的项目'+(projects.length?' · '+projects.length:''),projects.length?table(['项目名称','当前轮次','已测条件','当前状态','最近更新','快捷操作'],projects.map((p,i)=>{
  const r=p.rounds.at(-1),[t,k]=actionFor(p,r)
  return [btn(p.name,'openProject('+i+')','text'), '第 '+r.no+' 轮',unique(validRows(p).map(a=>JSON.stringify(a.x))).length,badge(({design:'待设计',next:p.proposal?'待确认':'可生成方案',records:'待录入',stats:'待分析'})[k],k==='records'?'wait':''),dateOf(p.updated),btn(t,`openProject(${i},'${k}',${r.no})`)]
 })):`<div class="empty">${icon('logo')}<h2>从一个研究问题开始</h2><p>新建空白项目，或用模拟数据体验从第一轮记录到下一轮推荐的全过程。</p>${row(btn('创建第一个项目','wizard()','pri','plus')+btn('打开模拟项目','demoV()'))}</div>`,projects.length?btn('打开模拟项目','demoV()','text'):'')+
 (oldBooks.length?box('旧版项目 · 只读来源',table(['名称','轮次','迁移'],oldBooks.map((b,i)=>[esc(b.profile?.name),b.rounds.length,btn('导入副本','guard(()=>migrate(oldBooks['+i+']))')]))):'')+
 '<div class="line foot">'+btn('查看操作指南','helpV()','text')+'<a href="classic.html" target="_blank" rel="noopener">打开旧版工作台</a></div>'
}
function demoV(){
 const p=blank();p.name='材料性能探索 · 模拟项目';p.purpose='比较两个因素对评分和成本的共同影响'
 p.x=[xDef('因素 A'),xDef('因素 B')];p.y=[yDef('评分'),{...yDef('成本'),dir:'min',weight:30}];p.repeat=2
 for(let n=1;n<=2;n++){
  const r=emptyRound(n);p.rounds[n-1]=r
  const pts=n===1?[[0,0],[0,10],[10,0],[10,10],[5,5],[0,5],[5,0],[10,5]]:[[3,8],[7,3],[5,10],[8,8],[2,4]]
  pts.forEach(([u,v],i)=>{for(let j=1;j<=2;j++){
   const a=sample(p,r,[u,v].map(String),'C'+(i+1),j)
   a.y=[90-.6*(u-7)**2-.5*(v-3)**2+(j===1?1:-1),20+u*2+v+j*.5].map(String);a.batch='B'+j;r.rows.push(a)
  }})
  r.reviewed=true
 }
 register(p)
}
