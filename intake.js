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
function sheetPreview(){
 let {data,at,name,direct}=pending
 let options=data.slice(0,100).map((r,i)=>'<option value="'+i+'" '+(i===at?'selected':'')+'>'+(i+1)+' · '+esc(r.slice(0,4).join(' / ').slice(0,70))+'</option>').join('')
 return '<h3>'+esc(name)+'</h3>'+(direct?importOptions():'')+'<label>选择表头行（按读取顺序） <select onchange="pending.at=+this.value;clearProposal();go(page)">'+options+'</select></label><div class="scroll">'+table((data[at]||[]).map(esc),data.slice(at+1,at+4).map(r=>r.map(esc)))+'</div>'+
 note('按原始数值读取。Excel 百分比可能显示为小数，请核对单位和编号。确认后保留原表附件。')+
 (direct?columnPanel():'')+row(button('确认表头，核对字段','acceptSheet()',true)+button('取消','pending=null;go(page)'))
}
async function acceptSheet(){
 let p=pending,r=current()
 try{
  let [head,...data]=normalize(p.data.slice(p.at)),name=$('quickName')?.value.trim(),mapping=infer(head,data)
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
   let exact=profile.schema===JSON.stringify(h)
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
  current().files.push({name:p.name,sample:'',data:raw});current().chart={}
  pending=null;persist();go(3);toast('已读取，请核对字段后分析')
 }catch(e){toast(e.message)}
}
function structureFields(p){
 if(p.mode==='plan')return ''
 const choices=p.mode==='train'?[['single','每个独立样本一行'],['nested','同一来源有多个视野或孔']]:[['single','独立样本'],['paired','配对条件'],['long','纵向重复测量'],['nested','存在技术重复']]
 return card('样本之间有什么关系？',row(choices.map(([v,n])=>button(n,"draft.structure='"+v+"';go(0)",(p.structure||'single')===v)).join(''))+
 (['paired','long'].includes(p.structure)?'<div class="form">'+field('subject','同一个体的标识列','例如 供体编号')+field('axis','条件或时间列','例如 时间点')+'</div>'+note('每个个体在同一组别、同一时点保留一行。技术重复需先汇总。'):
 p.structure==='nested'?note('同一样本的多个视野或技术重复请先汇总。按真实来源指定编号或验证分组。',true):note('请确认一条记录代表一次独立观测。')))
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
 profile.schema=JSON.stringify(h);profile.mapping=JSON.stringify(roles);persist();toast('已记住表头与字段用途')
}
