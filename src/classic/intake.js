function directStart(){pending=null;stage=5;go(0)}
function dropZone(direct){
 if(pending&&pending.direct===direct)return card('核对导入表格',sheetPreview())
 return card(direct?'从已有表格开始':'导入本轮结果','<div class="drop" ondragover="event.preventDefault()" ondrop="event.preventDefault();readSheet(event.dataTransfer.files[0],'+direct+')"><strong>拖入 Excel 或选择本地表格</strong><p>XLSX、CSV、TSV · 8 MB 以内 · 请先将公式转成值</p><input type="file" aria-label="选择实验数据表格" accept=".csv,.tsv,.xlsx" onchange="readSheet(this.files[0],'+direct+');this.value=\'\'"></div>'+(direct?row(button('返回工作台','stage=0;go(0)')+button('用模拟数据跟练','startPractice()')):''))
}
function guessHeader(a){
 let best=-Infinity,at=0
 a.slice(0,25).forEach((r,i)=>{
  const values=Array.from(r,x=>String(x??'').trim())
  if(!values.length||values.includes('')||new Set(values).size!==values.length)return
  const score=values.filter(v=>!Number.isFinite(+v)).length*2+values.length-i*.15
  if(score>best){best=score;at=i}
 })
 return at
}
function infer(head,data){
 let used=new Set()
 return head.map((v,j)=>{
  const a=data.map(r=>r[j]).filter(Boolean),numeric=a.length&&a.every(x=>Number.isFinite(+x))
  let role=/^(id|sample[ _-]?id|独立样本编号|样品编号|样本编号|编号|实验编号|样本id|样本号|sample|制备编号)$/i.test(v)?'id':
   /供体|配对|个体|受试|donor|subject|pair/i.test(v)?'subject':
   /时间|天数|time|day|时点/i.test(v)?'time':
   /浓度|剂量|dose|concentration|温度|药物|处理|组别|组名|分组|group|treatment|条件|condition|^组$/i.test(v)?'group':
   /编号|批次|序号|batch|重复|文件|轮次|日期|^n$|^no\./i.test(v)?'-':numeric?'measure':'-'
  if(['id','subject','time'].includes(role)&&used.has(role))role='-'
  used.add(role);return role
 })
}
async function readSheet(f,direct){
 if(!f)return
 const owner=current()
 try{
  if(!/\.(csv|tsv|xlsx)$/i.test(f.name)||f.size>8e6)throw Error('请选择 8 MB 以内的 CSV、TSV 或 XLSX')
  let data=/\.xlsx$/i.test(f.name)?await excel(await f.arrayBuffer()):csvParse(await f.text())
  if(owner!==current()||direct&&stage!==5&&page!==3||!direct&&page!==3)return
  pending={data,at:guessHeader(data),direct,name:f.name,file:f}
  go(page)
 }catch(e){toast(e.message)}
}
function readingOptions(head,data,direct){
 if(!head.some(x=>String(x).trim()===readingColumn))return ''
 if(direct||!profile||profile.schema)return note('这是图像与读数明细表。请打开创建它的项目，在「数据中心」导入，以便按正确的字段汇总。',true)
 const ids=head.findIndex(x=>String(x).trim()===profile.unit+'编号')
 const counts=new Map()
 for(const r of data){
  const key=String(r[ids]??'').trim()
  if(key)counts.set(key,(counts.get(key)||0)+1)
 }
 const values=readingMeasures(profile)
 const uneven=[...counts.values()].some(n=>n!==Number(profile.readings||1))
 return '<section class="readingPreview"><h3>按样本编号汇总</h3><p>'+data.length+' 条明细，识别到 '+counts.size+' 个样本编号。'+(uneven?'部分样本的读数与计划不同，按实际填写的有效值计算。':'')+'原始明细将保留为附件。</p>'+
 (values.length?'<p>样本内汇总的字段为 '+esc(values.join('、'))+'。空值不参与计算。不同条件或时点请分配不同的样本编号。</p><label>样本内汇总方式 <select id="readingMethod"><option value="mean">算术平均值</option><option value="median">中位数</option></select></label>':'<p>仅合并同一编号的记录，分类标签必须一致。</p>')+'</section>'
}
function readingSummary(){
 const info=current()?.readingInfo
 if(!info)return ''
 return note('已按样本编号汇总 · '+esc(info.raw)+' 条原始记录 → '+rows.length+' 条样本记录。'+(info.columns?'汇总方式为'+(info.method==='median'?'中位数':'算术平均值')+'，字段为 '+esc(info.columns)+'。':'')+'原表见下方附件。')
}
function sheetPreview(){
 let {data,at,name,direct}=pending
 let options=data.slice(0,100).map((r,i)=>'<option value="'+i+'" '+(i===at?'selected':'')+'>'+(i+1)+' · '+esc(r.slice(0,4).join(' / ').slice(0,70))+'</option>').join('')
 return '<h3>'+esc(name)+'</h3>'+(direct?importOptions():'')+'<label>选择表头行（按读取顺序） <select onchange="pending.at=+this.value;clearProposal();go(page)">'+options+'</select></label><div class="scroll">'+table((data[at]||[]).map(esc),data.slice(at+1,at+4).map(r=>r.map(esc)))+'</div>'+
 note('按原始数值读取。Excel 百分比可能显示为小数，请核对单位和编号。确认后保留原表附件。')+
 readingOptions(data[at]||[],data.slice(at+1),direct)+(direct&&!(data[at]||[]).includes(readingColumn)?columnPanel():'')+row(((data[at]||[]).includes(readingColumn)&&(direct||!profile||profile.schema)?'':button((data[at]||[]).includes(readingColumn)?'确认汇总，核对字段':'确认表头，核对字段','acceptSheet()',true))+button('取消','pending=null;go(page)'))
}
async function acceptSheet(){
 let p=pending,r=current()
 try{
  let [head,...data]=normalize(p.data.slice(p.at)),name=p.direct?$('quickName')?.value?.trim():'',mapping=infer(head,data)
  let readingInfo=null
  if(head.includes(readingColumn)){
   if(p.direct||!profile||profile.schema)throw Error('请从生成此表的原项目中导入明细表')
   const method=$('readingMethod')?.value||'mean'
   readingInfo={raw:data.length,method,columns:readingMeasures(profile).join('、')}
   ;[head,...data]=collapseReadings(profile,head,data,method)
   mapping=infer(head,data)
  }
  if(p.direct&&!name)throw Error('请填写项目名')
  if(!p.direct&&rows.length&&!confirm('替换本轮表格？原附件和笔记仍会保留。需保留旧表格映射时请取消并新开一轮。'))return
  const goal=p.goal,at=p.at,proposal=p.proposal&&$('useProposal')?.checked?p.proposal:null
  if(proposal&&p.goal!=='train')mapping=proposal
  let raw=await asData(p.file)
  if(pending!==p||r!==current()||goal!==p.goal||at!==p.at)return
  if(p.direct){
   let q={...initial('stats','other'),name,question:'比较不同条件下的测量结果',schema:JSON.stringify(head),mapping:JSON.stringify(mapping),outputs:head.filter((_,i)=>mapping[i]==='measure').join(',')||'测量值'}
   if(p.goal==='train'){
    q.mode='train';q.question='现有特征能否预测目标指标？';q.features='';q.outputs='';q.mapping=JSON.stringify(proposal||trainingMap(head,data))
   }
   layout(q);newBook(q)
  }
  const previous=book.rounds.slice(0,book.active).reverse().find(r=>JSON.stringify(r.h)===JSON.stringify(head))
  loadData([head,...data],p.name)
  if(profile.mode!=='train'){
   let exact=(profile.schema||profile.savedHead)===JSON.stringify(h)
   if(exact)roles=JSON.parse(profile.mapping)
   else roles=roles.map((v,i)=>v==='g'||v==='-'&&h[i]!==profile.batch&&(!splitFields(profile.context).includes(h[i])||['group','time'].includes(mapping[i]))?mapping[i]:v)
   if(profile.mode==='plan'||profile.group==='组合编号')roles=roles.map((v,i)=>['id','group'].includes(v)||splitFields(profile.outputs).includes(h[i])?v:'-')
   if(!exact&&profile.structure!=='paired'&&profile.structure!=='long')roles=roles.map(v=>v==='subject'||v==='time'?'-':v)
   if(profile.structure==='paired'||profile.structure==='long'){
    roles=roles.map((v,i)=>h[i]===profile.subject?'subject':h[i]===profile.axis?'time':v)
   }
   if(profile.mode==='plan'||profile.group==='组合编号')roles=roles.map((v,i)=>v==='group'&&h[i]!=='组合编号'?'-':v)
  }
  if(profile.mode==='train'&&profile.schema===JSON.stringify(h))roles=JSON.parse(profile.mapping)
  if(previous){roles=[...previous.roles];units=[...previous.units]}
  if(profile.schema===JSON.stringify(h))profile.mapping=JSON.stringify(roles)
  current().readingInfo=readingInfo
  current().files.push({name:p.name,sample:'',data:raw});current().chart={}
  pending=null;persist();go(3);toast('已读取，请核对字段后分析')
 }catch(e){toast(e.message)}
}
function structureFields(p){
 if(p.mode==='plan')return ''
 const choices=p.mode==='train'?[['single','每个独立样本一行'],['nested','同一来源有多个视野或孔']]:[['single','独立样本'],['paired','配对条件'],['long','纵向重复测量'],['nested','存在技术重复']]
 return card('样本之间有什么关系？',row(choices.map(([v,n])=>button(n,"draft.structure='"+v+"';go(0)",(p.structure||'single')===v)).join(''))+
 (['paired','long'].includes(p.structure)?'<div class="form">'+field('subject','同一个体的标识列','例如 供体编号')+field('axis','条件或时间列','例如 时间点')+'</div>'+note('同一个体的不同时间点用不同样本编号，保留相同个体编号。'):
 p.structure==='nested'?note('请在下方填写每个样本的图像或读数。使用明细表导入后，按样本编号汇总。'):note('请确认一条记录代表一次独立观测。')))
}
function structureCheck(p){
 if(['paired','long'].includes(p.structure)){
  if(!p.subject||!p.axis||p.subject===p.axis)throw Error('请分别填写个体编号及条件或时间列')
  if(p.subject===p.group||p.axis===p.group)throw Error('组别列用于区分队列，需与配对列和时间列不同。单队列可填统一组名。')
 }
}
function roleOptions(i){
 const opts={'-':'忽略',id:'记录编号',group:'分组因素',subject:'个体 / 配对编号',time:'配对条件 / 时间',measure:'测量指标'}
 return '<select onchange="edit('+i+',this.value)">'+Object.entries(opts).map(([k,v])=>'<option value="'+k+'" '+(roles[i]===k?'selected':'')+'>'+v+'</option>').join('')+'</select>'
}
function mappingView(){
 return card('确认字段用途',note('可同时选多个分组因素，如药物和剂量。配对或纵向数据需同时指定个体和条件列。无记录编号时将按行计数，请先合并技术重复。')+
 '<div class="scroll" id="roleTable">'+table(['字段','示例','用途','单位'],h.map((v,i)=>[esc(v),esc(rows[0][i]),roleOptions(i),'<input value="'+esc(units[i])+'" onchange="units['+i+']=this.value;persist()">']))+'</div>'+
 row(link('统计与绘图 →',4,true)+button('将当前字段保存为项目模板','saveMapping()')))
}
function saveMapping(){
 if(profile.mode!=='stats')return toast('请先转为分组分析项目')
 if(hasDetail(profile)){
  if(JSON.stringify(layout(profile).head)!==JSON.stringify(h))return toast('当前表头与明细模板不同。请按原模板导入后再保存映射。')
  profile.savedHead=JSON.stringify(h)
 }else profile.schema=JSON.stringify(h)
 profile.mapping=JSON.stringify(roles);persist();toast('已记住表头与字段用途')
}
