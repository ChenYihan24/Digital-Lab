// Local Gaussian process for a single quantitative outcome. Distances are
// calculated on the SAME finite grid as the first design, never on row IDs.
function gpObservations(p,rounds,target,space){
 const groups=new Map(),allowed=new Set(space.all.map(r=>r.join())),ids=new Set()
 let skipped=0
 for(const round of rounds){
  if(!round.rows.length)continue
  const cols=space.factors.map(f=>round.h.indexOf(f.name)),y=round.h.indexOf(target),id=round.h.indexOf(p.unit+'编号')
  if(round.h.includes(readingColumn))throw Error('请先在项目数据中心将图像或多次读数按样本汇总。')
  if([id,...cols,y].includes(-1))throw Error(round.label+' 缺少样本编号、因素或结果列。请保留项目模板的列名和单位。')
  round.rows.forEach((row,i)=>{
   const where=round.label+' 第 '+(i+2)+' 行'
   const r=space.encode(cols.map(j=>row[j])),key=r.join()
   if(!allowed.has(key))throw Error(where+' 不在可行网格内，请核对因素、单位和排除项。')
   if(!row[id]||ids.has(row[id]))throw Error(where+' 样本编号为空或跨行、跨轮重复。请使用唯一编号，同一样本多次测量需先汇总。')
   ids.add(row[id])
   if(!groups.has(key))groups.set(key,{r,values:[]})
   if(!String(row[y]??'').trim()){skipped++;return}
   if(!Number.isFinite(+row[y]))throw Error(where+' 的「'+target+'」应为数值。')
   groups.get(key).values.push(+row[y])
  })
 }
 const points=[]
 for(const g of groups.values()){
  if(!g.values.length)continue
  g.n=g.values.length
  g.mean=g.values.reduce((s,v)=>s+v,0)/g.n
  g.ss=g.values.reduce((s,v)=>s+(v-g.mean)**2,0)
  points.push(g)
 }
 if(points.length<3)throw Error('需要至少 3 个不同组合的有效结果，目前有 '+points.length+' 个。请先导入填好的实验表。')
 if(points.length>250)throw Error('本地高斯过程最多支持 250 个已测组合。请缩小研究范围。')
 return {points,groups,skipped}
}
function gpDot(a,b,n=a.length){
 let s=0
 for(let j=0;j<n;j++)s+=a[j]*b[j]
 return s
}
function gpSolve(L,b){
 const x=new Float64Array(b.length)
 for(let i=0;i<b.length;i++)x[i]=(b[i]-gpDot(L[i],x,i))/L[i][i]
 return x
}
function gpPosterior(p,rounds,target){
 const space=searchSpace(p),{points,groups,skipped}=gpObservations(p,rounds,target,space)
 const n=points.length,center=points.reduce((s,g)=>s+g.mean,0)/n
 const scale=Math.sqrt(points.reduce((s,g)=>s+(g.mean-center)**2,0)/n)
 if(!Number.isFinite(scale)||!scale)throw Error('组合均值无变化或数值超限，无法估计信号尺度。请核对结果和单位。')
 const z=points.map(g=>(g.mean-center)/scale)
 const df=points.reduce((s,g)=>s+g.n-1,0)
 const pooled=df?points.reduce((s,g)=>s+g.ss,0)/df/scale**2:0.01
 // Stabilize variance estimates for sparsely replicated conditions.
 const noise=points.map(g=>Math.max(1e-4,(g.ss/scale**2+2*pooled)/(g.n+1))/g.n)
 const distances=points.map(g=>points.map(h=>space.dist(g.r,h.r)))
 let best=null
 for(const length of [.12,.25,.5,1,2].map(x=>x*Math.sqrt(space.factors.length))){
  const kernel=d2=>{
   const t=Math.sqrt(5*d2)/length
   return (1+t+t*t/3)*Math.exp(-t)
  }
  const L=Array.from({length:n},()=>new Float64Array(n))
  let loss=0
  for(let i=0;i<n;i++){
   for(let j=0;j<i;j++)L[i][j]=(kernel(distances[i][j])-gpDot(L[i],L[j],j))/L[j][j]
   L[i][i]=Math.sqrt(1+noise[i]+1e-9-gpDot(L[i],L[i],i))
   loss+=Math.log(L[i][i])
  }
  const beta=gpSolve(L,z)
  loss+=gpDot(beta,beta)/2
  if(Number.isFinite(loss)&&(!best||loss<best.loss))best={loss,kernel,L,beta,length}
 }
 if(!best)throw Error('当前数值尺度下拟合失败，请检查异常读数和单位。')
 const {kernel,L,beta,length}=best
 const all=space.all.map((r,i)=>{
  const vec=gpSolve(L,points.map(g=>kernel(space.dist(r,g.r))))
  const mu=center+scale*gpDot(vec,beta)
  const variance=Math.max(0,1-gpDot(vec,vec))
  const sd=scale*Math.sqrt(variance),g=groups.get(r.join())
  if(![mu,sd,mu+1.96*sd,mu-1.96*sd].every(Number.isFinite))throw Error('预测数值超限，请检查单位。')
  return {r,idx:i+1,values:space.decode(r),vec,mu,variance,sd,observed:g?.mean,n:g?.n||0,state:g?(g.n?'已测':'缺结果'):'未测'}
 })
 return {all,space,kernel,scale,length,df,skipped,n,target,free:all.filter(a=>a.state==='未测').length,pooled}
}
// Greedy batch UCB. Condition future uncertainty on pending values at their
// posterior means. Displayed marginal SDs always remain the pre-batch values.
function gpBatch(model,direction,goal,kappa,count,times){
 if(!['max','min','near'].includes(direction)||direction==='near'&&(!String(goal).trim()||!Number.isFinite(+goal)))throw Error('请填写有限的目标值。')
 if(![0,1,2].includes(kappa))throw Error('请选择探索权重。')
 const n=integer(count,Math.min(30,model.free),'本轮新组合数')
 const pool=model.all.filter(a=>a.state==='未测').map(a=>({a,left:a.variance,projections:new Float64Array(n),utility:direction==='near'?-Math.abs(a.mu-Number(goal)):direction==='min'?-a.mu:a.mu}))
 const chosen=[]
 while(chosen.length<n){
  let idx=0,high=-Infinity
  for(let i=0;i<pool.length;i++){
   const s=pool[i],score=s.utility+kappa*model.scale*Math.sqrt(s.left)
   if(score>high){high=score;idx=i}
  }
  const b=pool.splice(idx,1)[0],pos=chosen.length
  chosen.push({...b.a,score:high,conditional:model.scale*Math.sqrt(b.left)})
  if(kappa===0||chosen.length===n)continue
  const den=Math.sqrt(b.left+Math.max(.0001,model.pooled)/times+1e-9)
  for(const s of pool){
   const cov=model.kernel(model.space.dist(s.a.r,b.a.r))-gpDot(s.a.vec,b.a.vec)-gpDot(s.projections,b.projections,pos)
   s.projections[pos]=cov/den
   s.left=Math.max(0,s.left-s.projections[pos]**2)
  }
 }
 return chosen
}
