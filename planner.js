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
 question:mode==='plan'?'如何在预算内覆盖不同因素水平？':question,structure:'single',subject:'',axis:'',name:'',count:'',rounds:'',times:'1',budget:'',batch:'批次',target:'reg',exclude:'',reference:''}
}
function integer(text,max,label){
 let n=Number(text)
 if(!Number.isInteger(n)||n<1||n>max)throw Error(label+'应为 1–'+max+' 的整数')
 return n
}
function combinations(p){
 const factors=p.levels.split('\n').filter(s=>s.trim()).map(s=>{
  let m=s.match(/^([^:：]+)[:：](.+)$/)
  if(!m)throw Error('每行按“因素名：水平1,水平2”填写')
  const values=splitFields(m[2])
  if(!m[1].trim()||values.length<2||new Set(values).size!==values.length)throw Error('每个因素至少需要两个不同的水平')
  let nums=values.map(Number),min=Math.min(...nums),span=Math.max(...nums)-min
  const numeric=nums.every(Number.isFinite)
  if(numeric&&new Set(nums).size!==nums.length)throw Error('同一因素含数值重复的水平')
  return {name:m[1].trim(),values,scaled:numeric?nums.map(v=>(v-min)/span):null}
 })
 if(!factors.length||factors.length>10)throw Error('请填写 1–10 个因素')
 const total=factors.reduce((n,f)=>n*f.values.length,1)
 if(total>10000)throw Error('候选组合超过 10000，请减少因素或水平')
 let all=[[]]
 for(let f of factors)all=all.flatMap(row=>f.values.map((_,j)=>row.concat(j)))
 const decode=r=>r.map((j,i)=>factors[i].values[j])
 const excluded=p.exclude.split('\n').filter(v=>v.trim()).map(splitFields)
 for(let x of excluded)if(x.length!==factors.length||x.some((v,i)=>!factors[i].values.includes(v)))throw Error('排除项需按因素顺序写出完整且有效的组合')
 all=all.filter(r=>!excluded.some(x=>decode(r).every((v,i)=>v===x[i])))
 let n=integer(p.budget,Math.min(250,all.length),'不同组合数'),times=integer(p.times,50,'每组合独立重复数')
 if(n*times>5000)throw Error('总记录数超过 5000')
 const pool=all.map(r=>({r,d:Infinity})),picked=[]
 const dist=(a,b)=>a.reduce((s,j,i)=>{let f=factors[i];return s+(f.scaled?(f.scaled[j]-f.scaled[b[i]])**2:Number(j!==b[i]))},0)
 // Keep a specified control, then greedily maximize distance to the nearest chosen condition.
 let first=p.reference.trim()?all.findIndex(r=>JSON.stringify(decode(r))===JSON.stringify(splitFields(p.reference))):0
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
  const r=pool.splice(best,1)[0].r
  picked.push(decode(r));r.forEach((j,i)=>use[i][j]++)
  for(let obj of pool)obj.d=Math.min(obj.d,dist(r,obj.r))
 }
 let runs=[]
 for(let rep=1;rep<=times;rep++)picked.forEach((r,j)=>runs.push(['C'+(j+1),rep,...r]))
 let seed=2026
 for(let i=runs.length-1;i>0;i--){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  let j=Math.floor(seed/4294967296*(i+1));[runs[i],runs[j]]=[runs[j],runs[i]]
 }
 return {total,available:all.length,runs,picked,names:factors.map(f=>f.name),missed:factors.flatMap((f,i)=>f.values.filter((_,j)=>!use[i][j]).map(v=>f.name+' '+v))}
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
 const count=p.schema?0:plan?plan.runs.length:p.count?integer(p.count,5000,'样本数'):0
 if(p.rounds)integer(p.rounds,5000,'实验轮次')
 return {head,plan,output,count,features,meta}
}
function templateRows(p){
 const {head,plan,count}=layout(p)
 return [head,...Array.from({length:count},(_,i)=>{
  const r=['S'+String(i+1).padStart(3,'0'),'','',...(plan?plan.runs[i]:[])]
  return r.concat(Array(head.length-r.length).fill(''))
 })]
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
if(typeof module!=='undefined')module.exports={initial,layout,templateRows,combinations,summarize}
