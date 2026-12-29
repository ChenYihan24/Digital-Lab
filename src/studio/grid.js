let rec,importing,trained,chartState,proposalState,attachmentQueue
function resetViews(){rec={all:false,search:'',sort:-1,dir:1,page:0,checked:new Set()};chartState={y:0,by:'round',style:'dots'};trained=proposalState=importing=attachmentQueue=null}
function sample(p,r,x=p.x.map(()=>''),c='',rep=1){
 let id='R'+r.no+'-S'+String(r.rows.length+1).padStart(3,'0')
 while(r.rows.some(a=>a.id===id))id+='a'
 return {id,c:c||'C'+(r.rows.length+1),rep,batch:'',x,y:p.y.map(()=>''),fail:'',note:'',measures:[]}
}
const colsV=p=>['样本编号','实验轮次','组合编号','独立重复序号','批次',...p.x.map(titleV),...p.y.map(titleV),'失败原因','备注']
const asRow=(a,r)=>[a.id,r.no,a.c,a.rep,a.batch,...a.x,...a.y,a.fail,a.note]
function exportRows(all=false,detail=false){
 const list=[colsV(P).concat(detail?['图像或读数序号']:[])]
 for(const r of all?P.rounds:[R])for(const a of r.rows){
  if(!detail)list.push(asRow(a,r))
  else for(let j=0;j<Math.max(+P.reads,a.measures.length);j++){
   const b=asRow(a,r);b.splice(5+P.x.length,P.y.length,...(a.measures[j]||P.y.map(()=>'')));list.push([...b,j+1])
  }
 }
 saveFile(P.name+(all?'-全部':'-R'+R.no)+(detail?'-明细':'')+'.csv',csv(list))
}
function addRoundV(){
 const n=prompt('输入新轮次的编号，支持从第 N 轮开始',P.rounds.at(-1).no+1);if(!n)return
 const no=integer(n,9999,'轮次')
 if(P.rounds.some(r=>r.no===no))fail('该轮已存在，请切换轮次')
 snapshot('添加轮次');if(P.rounds.length===1&&!R.rows.length&&!R.files.length&&!R.note)P.rounds=[]
 P.rounds.push(emptyRound(no));P.rounds.sort((a,b)=>a.no-b.no);P.proposal=null;switchRound(no)
}
function recordsView(){
 const rail=btn('全部数据',"rec.all=true;rec.page=0;goV('records')",rec.all?'picked':'')+P.rounds.map(r=>btn('第 '+r.no+' 轮 · '+r.rows.filter(complete).length+'/'+r.rows.length,'switchRound('+r.no+')',!rec.all&&r===R?'picked':'')).join('')+btn('添加轮次','guard(addRoundV)','text','plus')
 const acts=rec.all?'':btn('导入表格','sheetStart()','pri','upload')+btn('图像 / FCS / 附件','filesStart()')+btn('添加样本','addSample()','','plus')
 return line('实验记录',acts,rec.all?'跨轮查看。选择某一轮即可编辑。':'第 '+R.no+' 轮 · 双击单元格或按 Enter 编辑，可从 Excel 粘贴矩形区域。')+
 `<div class="records"><div class="rlist">${rail}</div><section class="work"><div class="line">${input('findV',rec.search,'筛选样本、条件、备注','search',"oninput='rec.search=this.value;rec.page=0;paintGrid()'")}${row((rec.all?'':btn('批量修改','bulkEdit()')+btn('明细模板','exportRows(false,true)'))+btn('导出 CSV','exportRows(rec.all)','','down'))}</div><div id="dataGrid">${gridV()}</div>${rec.all?'':label('本轮观察与结论',`<textarea onchange="R.note=this.value;persistV()">${esc(R.note)}</textarea>`)+fileListV()}</section></div>`
}
function visibleRows(){
 const list=(rec.all?P.rounds:[R]).flatMap(r=>r.rows.map((a,i)=>({r,a,i,b:asRow(a,r)}))).filter(o=>o.b.join(' ').toLowerCase().includes(rec.search.toLowerCase()))
 if(rec.sort>=0)list.sort((u,v)=>rec.dir*String(u.b[rec.sort]).localeCompare(String(v.b[rec.sort]),'zh',{numeric:true}))
 return list
}
function gridV(){
 const list=visibleRows(),head=colsV(P)
 rec.page=Math.min(rec.page,Math.max(0,Math.ceil(list.length/40)-1))
 const data=list.slice(rec.page*40,rec.page*40+40)
 if(!data.length)return '<div class="empty"><h3>'+(rec.search?'未找到匹配记录':'还没有样本')+'</h3>'+(rec.all||rec.search?'':row(btn('生成实验方案',"goV('next')")+btn('粘贴或导入数据','sheetStart()')) )+'</div>'
 return `<div class="scroll sheet"><table><thead><tr><th>详情</th>${head.map((v,j)=>`<th>${btn(v+(rec.sort===j?(rec.dir===1?' ↑':' ↓'):''),`rec.dir=rec.sort===${j}?-rec.dir:1;rec.sort=${j};paintGrid()`,'plain')}</th>`).join('')}<th>文件</th><th>状态</th></tr></thead><tbody>`+
 data.map(({a,b,i,r},z)=>`<tr><td>${rec.all?'':`<input type="checkbox" aria-label="选择样本 ${esc(a.id)}" ${rec.checked.has(i)?'checked':''} onchange="if(this.checked)rec.checked.add(${i});else rec.checked.delete(${i})">`}${btn('查看',`inspectRow(${r.no},${i})`,'text')}</td>${b.map((v,j)=>`<td ${rec.all||j===1?'':`tabindex="0" ondblclick="editCell(this,${i},${j})" onkeydown="if(event.key==='Enter'&&event.target===this)editCell(this,${i},${j})" onpaste="pasteCells(event,${z},${j})"`}>${esc(v)}</td>`).join('')}<td>${r.files.filter(f=>f.id===a.id).length}</td><td>${a.fail?badge('失败','bad'):complete(a)?badge('已完成'):badge('待录入','wait')}</td></tr>`).join('')+
 '</tbody></table></div>'+row((rec.page?btn('上一页','rec.page--;paintGrid()'):'')+'<span>第 '+(rec.page+1)+' 页 · 共 '+list.length+' 行</span>'+(rec.page*40+40<list.length?btn('下一页','rec.page++;paintGrid()'):'')+(rec.all?'':btn('前往数据分析',"goV('stats')",'text')))
}
function paintGrid(){const old=$('dataGrid').querySelector('.sheet'),pos=[old?.scrollLeft||0,old?.scrollTop||0];$('dataGrid').innerHTML=gridV();$('dataGrid').querySelector('.sheet')?.scrollTo(...pos)}
function editCell(td,i,j){
 if(td.querySelector('input'))return
 const old=td.textContent;td.innerHTML=input('editing',old)
 const el=$('editing');el.focus();el.select()
 el.onkeydown=e=>{if(e.key==='Escape')el.value=old;if(['Escape','Enter'].includes(e.key))el.blur()}
 el.onblur=()=>{if(el.value.trim()!==old)guard(()=>commitCells([[i,j,el.value.trim()]]));if(td.contains(el))td.textContent=old}
}
function commitCells(edits){
 const data=clone(R.rows)
 for(const [i,j,v] of edits){
  if(j===1){if(+v!==R.no)fail('不能直接改轮次，请从导入入口按轮次拆分');continue}
  if(j<0||j>=colsV(P).length)fail('粘贴区域超过表格列数')
  const a=data[i],b=asRow(a,R);b[j]=v
  if(!b[0]||!b[2])fail('样本编号、组合编号不能为空')
  integer(b[3],5000,'重复序号')
  ;[a.id,,a.c,a.rep,a.batch]=b
  a.x=b.slice(5,5+P.x.length);a.y=b.slice(5+P.x.length,-2);a.fail=b.at(-2);a.note=b.at(-1)
  if(a.y.some(x=>x!==''&&!finite(x)))fail('测量值只允许数值，缺失请留空')
 }
 if(unique(data.map(a=>a.id)).length!==data.length)fail('本轮样本编号重复')
 snapshot('编辑 '+edits.length+' 个单元格')
 for(const f of R.files){const i=R.rows.findIndex(a=>a.id===f.id);if(i>=0)f.id=data[i].id}
 R.rows=data;changed();paintGrid()
}
function pasteCells(e,z,j){
 const raw=e.clipboardData.getData('text/plain').replace(/\r?\n$/,'')
 if(e.target.tagName==='INPUT'&&!/[\t\n]/.test(raw))return
 e.preventDefault()
 const list=visibleRows(),edits=[]
 for(const [k,line] of raw.split(/\r?\n/).entries()){
  const dest=list[rec.page*40+z+k];if(!dest)return toast('行数不足，请先添加样本或通过导入入口粘贴整表')
  line.split('\t').forEach((v,l)=>edits.push([dest.i,j+l,v.trim()]))
 }
 if(edits.length>1&&!confirm('将修改 '+edits.length+' 个单元格，确认粘贴？'))return
 guard(()=>commitCells(edits))
}
function bulkEdit(){
 if(!rec.checked.size)return toast('请先勾选需要批量修改的行')
 modal('批量修改 · '+rec.checked.size+' 行',label('字段',sel('bulkCol',colsV(P).map((v,i)=>[i,v]).slice(2)))+label('新值',input('bulkValue'))+btn('应用修改',"guard(()=>{commitCells([...rec.checked].map(i=>[i,+val('bulkCol'),val('bulkValue')]));closePop()})",'pri'))
}
function addSample(i){
 const a=R.rows[i],c=a?.c,rep=c?Math.max(...R.rows.filter(v=>v.c===c).map(v=>+v.rep))+1:1
 snapshot('添加样本');R.rows.push(sample(P,R,a?.x.slice(),c,rep));changed()
 rec.search='';rec.sort=-1;rec.page=Math.floor((R.rows.length-1)/40);goV('records',true)
}
function inspectRow(no,i){
 const r=P.rounds.find(t=>t.no===no),a=r.rows[i],editable=r===R&&!rec.all
 modal('样本 '+a.id,`<p>第 ${no} 轮　·　${esc(a.c)}　·　独立重复 ${esc(a.rep)}</p>`+
 table(['字段','数值'],[...P.x,...P.y].map((f,j)=>[esc(titleV(f)),esc([...a.x,...a.y][j])]))+
 (editable?row(btn('添加独立重复','addSample('+i+')')+btn('移除这条记录','removeSample('+i+')','danger')+btn('关联原始文件','filesStart('+i+')')):'')+
 (P.y.length?more('样本内多次读数 · '+a.measures.length+' 条',editable?label('每行一次读数，按指标顺序用逗号或制表符分隔',`<textarea id="detailValues">${esc(a.measures.map(m=>m.join('\t')).join('\n'))}</textarea>`)+sel('detailFunc',['均值','中位数'])+btn('汇总到样本','guard(()=>summarizeV('+i+'))'):esc(a.measures.map(String).join(' / '))):'')+
 fileListV(r,a.id)+note(a.fail?'失败原因　'+a.fail:a.note||'可在表格中双击备注或失败原因进行编辑。'))
 $('modal').classList.add('drawer')
}
function removeSample(i){
 if(!confirm('移除该样本？关联文件将保留在本轮。'))return
 snapshot('移除样本');R.files.forEach(f=>{if(f.id===R.rows[i].id)f.id=''});R.rows.splice(i,1);rec.checked.clear();changed();goV('records')
}
function mergeMeasures(arr,median=false,p=P){
 return p.y.map((_,j)=>{
  const vals=arr.map(m=>m[j]??'').filter(v=>v!=='').map(num).sort((a,b)=>a-b)
  if(!vals.every(Number.isFinite))fail('读数包含非数值')
  if(!vals.length)return ''
  return String(median?(vals[Math.floor((vals.length-1)/2)]+vals[Math.floor(vals.length/2)])/2:avg(vals))
 })
}
function summarizeV(i){
 const list=val('detailValues').split(/\r?\n/).map(s=>s.split(/[,，\t]/).map(x=>x.trim()))
 if(!val('detailValues')||list.some(m=>m.length!==P.y.length))fail('请每行填写 '+P.y.length+' 列')
 const y=mergeMeasures(list,val('detailFunc')==='中位数');snapshot('汇总复测');Object.assign(R.rows[i],{measures:list,y});changed();goV('records',true)
}
