// Project templates, independent of the UI and the prediction engine.
const modes={train:'训练预测模型',stats:'分析已有数据',plan:'生成首轮组合'}
const kinds={image:'细胞图像',flow:'药物与流式',material:'材料与工艺',other:'自定义实验'}
const splitFields=s=>s.split(/[,，\n]/).map(v=>v.trim()).filter(Boolean)
function initial(mode,kind){
 const [unit,features,group,outputs,context,levels,question]={
 image:['独立培养样本','细胞面积 (μm²),圆度 (1),纹理对比度 (1)','培养条件','干性评分 (1)','图像文件名,供体编号,成像设置,标签来源','培养条件: A,B,C\n观察时间点: T1,T2','能否用细胞图像特征预测独立测得的干性评分？'],
 flow:['独立处理样本','药物浓度 (μM),处理时间 (h)','药物组','阳性率 (%),MFI (a.u.)','FCS文件名,供体编号,门控版本,母群,有效事件数','药物组: A,B,C\n剂量档: 低,高','不同药物组的阳性率和荧光强度有何差异？'],
 material:['独立制备','浓度 (%),温度 (℃)','配方组','弹性模量 (kPa)','材料批号,仪器编号','材料: A,B,C\n工艺: P1,P2','如何比较不同配方的材料性能？'],
 other:['独立样本','','处理组','','','','']
 }[kind]
 return {mode,kind,unit,features,group,outputs:mode==='train'?splitFields(outputs)[0]||'':outputs,context,levels,
 design:'legacy',question:mode==='plan'?'如何在预算内覆盖不同因素水平？':question,structure:'single',subject:'',axis:'',name:'',count:'',conditions:'',perCondition:'',blocks:'',readings:'',rounds:'',times:'1',budget:'',batch:'批次',target:'reg',exclude:'',reference:''}
}
function integer(text,max,label){
 let n=Number(text)
 if(!Number.isInteger(n)||n<1||n>max)throw Error(label+'应为 1–'+max+' 的整数')
 return n
}
// A finite, reproducible grid is shared by design, data validation and GP inference.
function searchSpace(p){
 const factors=p.levels.split('\n').filter(s=>s.trim()).map(s=>{
  const m=s.match(/^([^:：]+)[:：](.+)$/)
  if(!m||!m[1].trim())throw Error('每行填写因素名和范围，例如 温度 (℃)：20..40')
  const name=m[1].trim(),spec=m[2].trim()
  if(spec.includes('..')||/[~～至]/.test(spec)&&!/[，,]/.test(spec)){
   const parts=spec.split(/(?:\.\.|[~～至@])/).map(x=>x.trim()),[lo,hi,step]=parts.map(Number)
   if(![2,3].includes(parts.length)||parts.some(x=>!x||!Number.isFinite(+x))||!(hi>lo)||!Number.isFinite(hi-lo)||step!==undefined&&!(step>0))throw Error(name+' 范围应从小到大，示例 0..10 或 0..10@2')
   const count=step?Math.floor((hi-lo)/step+1e-10)+1:0
   if(step&&(!Number.isFinite(count)||count<2||count>10000))throw Error(name+' 请调整步长，至少 2 个水平，最多 10000 个')
   return {name,lo,hi,step,count}
  }
  const values=splitFields(spec)
  if(values.length<2||new Set(values).size!==values.length)throw Error('每个因素至少需要两个不同的水平')
  return {name,values,count:values.length}
 })
 if(!factors.length||factors.length>10)throw Error('请填写 1–10 个因素')
 if(new Set(factors.map(f=>f.name)).size!==factors.length)throw Error('因素名不能重复')
 const fixed=factors.reduce((n,f)=>n*(f.count||1),1),auto=factors.filter(f=>!f.count).length
 const levels=auto?Math.min(11,Math.floor((10000/fixed)**(1/auto)+1e-10)):1
 if(levels<2&&auto||fixed*levels**auto>10000)throw Error('候选组合超过 10000，请减少因素或水平')
 for(const f of factors){
  if(!f.values)f.values=Array.from({length:f.count||levels},(_,j)=>{
   const v=f.step?f.lo+j*f.step:j===levels-1?f.hi:f.lo+(f.hi-f.lo)*(j/(levels-1))
   return String(+Math.min(f.hi,v).toPrecision(14))
  })
  const nums=f.values.map(Number)
  if(nums.every(Number.isFinite)){
   const min=Math.min(...nums),span=Math.max(...nums)-min
   if(new Set(nums).size!==nums.length||!Number.isFinite(span))throw Error(f.name+' 数值重复或跨度异常，请调整单位')
   f.scaled=nums.map(v=>(v-min)/span)
  }
 }
 const total=factors.reduce((n,f)=>n*f.values.length,1)
 let all=[[]]
 for(let f of factors)all=all.flatMap(row=>f.values.map((_,j)=>row.concat(j)))
 const decode=r=>r.map((j,i)=>factors[i].values[j])
 const encode=vals=>vals.length===factors.length?vals.map((v,i)=>{
  const f=factors[i]
  return f.scaled&&String(v??'').trim()?f.values.findIndex(x=>+x===+v):f.values.indexOf(v)
 }):[]
 const banned=new Set()
 for(const line of p.exclude.split('\n').filter(v=>v.trim())){
  const r=encode(splitFields(line))
  if(!r.length||r.includes(-1))throw Error('排除项需按因素顺序填写网格中的完整组合')
  banned.add(r.join())
 }
 all=all.filter(r=>!banned.has(r.join()))
 if(!all.length)throw Error('已排除全部候选组合')
 const dist=(a,b)=>a.reduce((s,j,i)=>{let f=factors[i];return s+(f.scaled?(f.scaled[j]-f.scaled[b[i]])**2:Number(j!==b[i]))},0)
 return {all,factors,dist,decode,encode,total}
}
function designBudget(space){
 const k=space.all.length
 return Math.min(k>3?k-1:k,Math.max(4,2*space.factors.length+1))
}
function combinations(p){
 const space=searchSpace(p),{all,decode,encode,dist,factors,total}=space
 const n=integer(p.budget||designBudget(space),Math.min(250,all.length),'不同组合数'),times=integer(p.times,50,'每组合独立重复数')
 if(n*times>5000)throw Error('总记录数超过 5000')
 const pool=all.map(r=>({r,d:Infinity})),picked=[]
 const specified=p.reference.trim()?encode(splitFields(p.reference)).join():null
 let first=specified!==null?all.findIndex(r=>r.join()===specified):0
 if(specified===null&&p.design==='maximin'){
  let min=Infinity
  all.forEach((r,i)=>{
   const v=r.reduce((s,j,k)=>s+(factors[k].scaled?(factors[k].scaled[j]-.5)**2:0),0)
   if(v<min){first=i;min=v}
  })
 }
 let spacing=Infinity
 if(p.selection){
  const allowed=new Set(all.map(r=>r.join()))
  if(!Array.isArray(p.selection)||p.selection.length!==n||new Set(p.selection.map(r=>Array.isArray(r)?encode(r).join():'')).size!==n)throw Error('推荐组合有重复或缺失')
  for(const r of p.selection)if(!allowed.has(encode(r).join()))throw Error('推荐组合超出候选空间')
 }
 if(first<0)throw Error('必选组合无效或已排除')
 let use=factors.map(f=>f.values.map(()=>0))
 while(picked.length<n){
  let best=first
  if(picked.length){
   let high=-1,cost=Infinity
   pool.forEach(({r,d},idx)=>{
    const penalty=r.reduce((s,j,i)=>s+use[i][j],0)
    if(d>high||d===high&&penalty<cost){best=idx;high=d;cost=penalty}
   })
  }
  if(p.selection){const key=encode(p.selection[picked.length]).join();best=pool.findIndex(o=>o.r.join()===key)}
  spacing=Math.min(spacing,pool[best].d)
  const r=pool.splice(best,1)[0].r
  picked.push(decode(r));r.forEach((j,i)=>use[i][j]++)
  for(let obj of pool)obj.d=Math.min(obj.d,dist(r,obj.r))
 }
 let runs=[]
 for(let rep=1;rep<=times;rep++)picked.forEach((r,j)=>runs.push([(p.iteration?'R'+p.iteration+'-':'')+'C'+(j+1),rep,...r]))
 let seed=2026
 for(let i=runs.length-1;i>0;i--){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  let j=Math.floor(seed/4294967296*(i+1));[runs[i],runs[j]]=[runs[j],runs[i]]
 }
 return {total,spacing:Math.sqrt(spacing),grid:factors.map(f=>f.values.length),available:all.length,runs,picked,names:factors.map(f=>f.name),missed:factors.flatMap((f,i)=>f.values.filter((_,j)=>!use[i][j]).map(v=>f.name+' '+v))}
}
// Observation IDs stay unique in the analysis table. Only the detail table repeats them.
const readingColumn='图像或读数序号'
function repeatDesign(p){
 const plan=p.mode==='plan',paired=['paired','long'].includes(p.structure)
 const k=plan?integer(p.budget||designBudget(searchSpace(p)),250,'组合数'):!paired&&p.conditions?integer(p.conditions,5000,'条件数'):0
 const n=plan?integer(p.times,50,'独立重复数'):!paired&&p.perCondition?integer(p.perCondition,5000,'独立重复数'):1
 const batches=k&&!plan&&p.blocks?integer(p.blocks,5000,'批次数'):1
 const reads=p.readings?integer(p.readings,5000,'图像或读数的数量'):1
 const count=k?k*n*batches:p.count?integer(p.count,5000,'记录行数'):0
 if(!paired&&!k&&(p.blocks||p.perCondition))throw Error('请填写每批条件数。只有一个条件时填 1。')
 if(count>5000)throw Error('样本记录超过 5000 行，请减少条件或重复数')
 if(count*reads>5000)throw Error('明细超过 5000 行，请按批次拆分项目或使用样本汇总表')
 return {k,n,batches,reads,count,paired}
}
function layout(p){
 const plan=p.mode==='plan'?combinations(p):null
 const output=splitFields(p.outputs),meta=splitFields(p.context).filter(v=>v!==p.batch&&v!==p.unit+'编号'),features=splitFields(p.features)
 if(p.schema&&['stats','train'].includes(p.mode)){
  const head=JSON.parse(p.schema)
  if(!Array.isArray(head)||!head.length||head.length>80||head.some(v=>typeof v!=='string'||!v.trim()||/^[=+@-]/.test(v))||new Set(head).size!==head.length)throw Error('请检查表头，列名须唯一且不以公式符开头')
  return {head,plan:null,output,count:0,features,meta}
 }
 if(!p.unit.trim()||!p.batch.trim()||!output.length)throw Error('请填写实验单位、分组编号列和结果指标')
 if(p.mode==='train'&&(features.length<1||features.length>15||output.length!==1))throw Error('训练任务需要 1–15 个输入和一个目标')
 if(p.mode==='stats'&&!p.group.trim())throw Error('请填写组别列名')
 let head=[p.unit+'编号',p.batch,'实验轮次',...(plan?['组合编号','独立重复序号',...plan.names]:p.mode==='stats'?[p.group,...features]:features),...meta,...output]
 if(['paired','long'].includes(p.structure))for(const v of [p.subject,p.axis])if(v&&!head.includes(v))head.push(v)
 if(head.length>80||new Set(head).size!==head.length||head.some(x=>/^[=+@-]/.test(x)))throw Error('列名须唯一且不以公式符开头，最多 80 列。请检查是否重复填写同一字段')
 const {count,reads,k}=repeatDesign(p)
 if(reads>1||k&&!plan)detailHeader(p,head)
 if(p.rounds)integer(p.rounds,5000,'实验轮次')
 return {head,plan,output,count,features,meta}
}
function templateRows(p){
 const {head,plan,count}=layout(p)
 return [head,...Array.from({length:count},(_,i)=>{
  const r=[(p.iteration?'R'+p.iteration+'-':'')+'S'+String(i+1).padStart(3,'0'),'',p.iteration||'',...(plan?plan.runs[i]:[])]
  return r.concat(Array(head.length-r.length).fill(''))
 })]
}
function detailHeader(p,head){
 const added=[...(p.mode!=='plan'&&p.conditions&&!['paired','long'].includes(p.structure)?['条件序号','独立重复序号']:[]),readingColumn]
 const cols=[...head,...added]
 if(cols.length>80||new Set(cols).size!==cols.length)throw Error('明细表需预留条件序号、独立重复序号和图像或读数序号，合计不能超过 80 列')
 return cols
}
function detailRows(p){
 const [head,...sample]=templateRows(p),cols=detailHeader(p,head)
 const {k,n,batches,reads}=repeatDesign(p)
 return [cols,...sample.flatMap((row,i)=>{
  const out=[...row]
  if(k&&p.mode!=='plan'){
   if(batches>1)out[1]='B'+String(1+Math.floor(i/(n*k))).padStart(2,'0')
   out.push('C'+(1+Math.floor(i/n)%k),i%n+1)
  }
  return Array.from({length:reads},(_,j)=>[...out,j+1])
 })]
}
function collapseReadings(p,head,data,method){
 const {head:base,meta}=layout(p)
 const id=head.indexOf(p.unit+'编号'),seq=head.indexOf(readingColumn)
 if(p.schema||id<0||seq<0||base.some(c=>!head.includes(c)))throw Error('请使用该项目的明细模板，保留样本编号和全部原始列')
 const extra=head.filter(c=>!base.includes(c)&&!['条件序号','独立重复序号',readingColumn].includes(c))
 if(extra.length)throw Error('明细表含模板外的列，请先核对「'+extra[0]+'」')
 if(!['mean','median'].includes(method))throw Error('请选择同一样本内的汇总方式')
 const groups=new Map(),measure=new Set(readingMeasures(p))
 for(const r of data){
  const key=r[id],idx=Number(r[seq])
  if(!key||!Number.isSafeInteger(idx)||idx<1)throw Error('每行都需要样本编号和从 1 开始的图像或读数序号')
  if(!groups.has(key))groups.set(key,new Map())
  const g=groups.get(key)
  if(g.has(idx))throw Error(key+' 的第 '+idx+' 个序号重复，请核对明细')
  g.set(idx,r)
 }
 const rows=[]
 for(const [key,g] of groups){
  const list=[...g.values()]
  const one=head.map((column,i)=>{
   if(i===seq)return ''
   const filled=list.map(r=>r[i]).filter(v=>v!=='')
   if(!filled.length)return ''
   const values=[...new Set(filled)]
   if(measure.has(column)){
    const x=filled.map(Number)
    if(!x.every(Number.isFinite))throw Error(key+' 的「'+column+'」含非数值，请核对单位')
    const mid=Math.floor(x.length/2)
    if(method==='median')x.sort((a,b)=>a-b)
    const value=method==='mean'?x.reduce((s,v)=>s+v,0)/x.length:(x[mid]+x[Math.floor((x.length-1)/2)])/2
    if(!Number.isFinite(value))throw Error(key+' 的数值超出可计算范围')
    return String(value)
   }
   if(meta.includes(column)&&![p.subject,p.axis].includes(column))return values.join(' | ')
   if(values.length>1)throw Error(key+' 的「'+column+'」不一致，请检查编号，跨条件或时间点请用不同样本编号')
   return values[0]
  })
  rows.push(base.map(c=>one[head.indexOf(c)]))
 }
 return [base,...rows]
}
function readingMeasures(p){
 const out=p.mode==='train'&&p.target==='cls'?[]:splitFields(p.outputs)
 return p.mode==='train'&&p.kind==='image'?[...splitFields(p.features),...out]:out
}
function summarize(data,id,g,targets){
 if(id<0||g<0||!targets.length)throw Error('请选择独立编号、组别和至少一个数值指标')
 if(data.some(r=>!r[id]||!r[g]))throw Error('独立编号与组别不可缺失')
 if(new Set(data.map(r=>r[id])).size!==data.length)throw Error('独立编号重复。请先按实验单位汇总技术重复，配对或纵向数据需另行分析。')
 const groups=new Map()
 for(let r of data){if(!groups.has(r[g]))groups.set(r[g],[]);groups.get(r[g]).push(r)}
 if(groups.size>250)throw Error('组别超过 250，请核对分组列')
 return [...groups].flatMap(([key,a])=>targets.map(j=>{
  const values=a.map(r=>r[j]).filter(v=>v!=='').map(Number).sort((x,y)=>x-y)
  if(!values.every(Number.isFinite))throw Error('指标列包含非数值，请移除单位、百分号或文字')
  const n=values.length,avg=values.reduce((s,v)=>s+v,0)/n
  return [key,j,n,a.length-n,avg,n>1?Math.sqrt(values.reduce((s,v)=>s+(v-avg)**2,0)/(n-1)):NaN,n?(values[Math.floor(n/2)]+values[Math.floor((n-1)/2)])/2:NaN]
 }))
}
if(typeof module!=='undefined')module.exports={initial,layout,templateRows,combinations,summarize,repeatDesign,detailRows,collapseReadings}
