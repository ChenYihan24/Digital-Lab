const methods=[['auto','自动推荐'],['linear','线性回归'],['forest','随机森林'],['gp','高斯过程'],['boost','梯度提升树']]
const methodName=k=>methods.find(a=>a[0]===k)?.[1]||esc(k)
function coordinates(p,values){
 const x=[],part=[]
 let outside=false
 p.x.forEach((f,j)=>{
  const v=values[j],start=x.length
  if(f.type==='类别'){
   const choices=splitFields(f.list)
   if(!choices.includes(String(v)))fail(f.name+' 含未知类别或缺失值')
   x.push(...choices.map(t=>t===String(v)?Math.SQRT1_2:0))
  }else{
   if(!finite(v)||f.type==='整数'&&!Number.isInteger(+v)||!(+f.hi>+f.lo))fail('请核对 '+f.name+' 的数值与范围')
   const u=(+v-f.lo)/(f.hi-f.lo);outside||=u<0||u>1;x.push(u)
  }
  part.push([start,x.length])
 })
 if(!x.length||x.length>64)fail('请设置 1–64 个编码后的输入变量')
 return {x,part,outside}
}
function dataset(p,j,rs){
 const out=[]
 for(const r of rs)for(const a of r.rows){
  if(a.fail||!finite(a.y[j]))continue
  const {x,part,outside}=coordinates(p,a.x)
  if(outside)fail('样本 '+a.id+' 超出设计范围，请核对单位或修订范围')
  out.push({x,part,y:+a.y[j],no:r.no,id:a.id,batch:a.batch,key:JSON.stringify(x)})
 }
 return out
}
function triangular(A,z){
 const L=A.map(()=>new Float64Array(A.length))
 let det=0
 for(let i=0;i<L.length;i++){
  for(let j=0;j<i;j++)L[i][j]=(A[i][j]-gpDot(L[i],L[j],j))/L[j][j]
  L[i][i]=Math.sqrt(A[i][i]-gpDot(L[i],L[i],i));det+=Math.log(L[i][i])
 }
 const b=gpSolve(L,z)
 return {L,b,loss:det+gpDot(b,b)/2}
}
function fitGP(data){
 const buckets=new Map()
 for(const a of data){if(!buckets.has(a.key))buckets.set(a.key,{x:a.x,y:[]});buckets.get(a.key).y.push(a.y)}
 const pts=[...buckets.values()],n=pts.length
 if(n<2||n>250)fail('高斯过程需要 2–250 个训练组合')
 const means=pts.map(p=>avg(p.y)),center=avg(means),scale=dev(means)
 if(!scale||!finite(scale))fail('不同组合的均值没有变化')
 const z=means.map(y=>(y-center)/scale),df=data.length-n
 const ss=pts.map((p,i)=>p.y.reduce((s,v)=>s+((v-means[i])/scale)**2,0))
 const pooled=df?ss.reduce((s,v)=>s+v,0)/df:.01
 const noise=pts.map((p,i)=>Math.max(.0001,(ss[i]+2*pooled)/(p.y.length+1))/p.y.length)
 const dist=(x,y)=>Math.sqrt(5*x.reduce((s,v,i)=>s+(v-y[i])**2,0))
 const D=pts.map(a=>pts.map(b=>dist(a.x,b.x)))
 let best
 for(const len of [.12,.25,.5,1,2].map(v=>v*Math.sqrt(data[0].part.length))){
  const kernel=t=>(1+t+t*t/3)*Math.exp(-t)
  const A=D.map((r,i)=>r.map((d,j)=>kernel(d/len)+(i===j?noise[i]+1e-8:0)))
  const m=triangular(A,z)
  if(finite(m.loss)&&(!best||best.loss>m.loss))best={...m,len,kernel}
 }
 if(!best)fail('无法拟合，请调整数据单位')
 return x=>{
  const v=gpSolve(best.L,pts.map(p=>best.kernel(dist(p.x,x)/best.len)))
  return {mu:center+scale*gpDot(v,best.b),sd:scale*Math.sqrt(Math.max(0,1-gpDot(v,v)))}
 }
}
function fitV(type,d,depth=30){
 if(type==='gp')return fitGP(d)
 if(type==='forest'){const m=forest(d,false);return x=>({mu:m.predict(x)})}
 const base=avg(d.map(r=>r.y))
 if(type==='linear'){
  const vars=d.map(r=>[1,...r.x]),A=vars[0].map((_,i)=>vars[0].map((_,j)=>vars.reduce((s,v)=>s+v[i]*v[j],0)+(i===j?1e-7:0)))
  const {L,b}=triangular(A,vars[0].map((_,i)=>vars.reduce((s,v,j)=>s+v[i]*d[j].y,0)))
  return x=>({mu:gpDot(gpSolve(L,[1,...x]),b)})
 }
 const trees=[],res=d.map(r=>r.y-base)
 const splits=d[0].x.flatMap((_,i)=>{
  const v=unique(d.map(r=>r.x[i])).sort((a,b)=>a-b)
  return v.slice(1).flatMap((t,j)=>j%Math.ceil(v.length/32)?[]:[{i,t:(t+v[j])/2}])
 })
 for(let k=0;k<depth;k++){
  let best
  for(const {i,t} of splits){
   let l=0,m=0,r=0
   d.forEach((a,j)=>{if(a.x[i]<=t){l+=res[j];m++}else r+=res[j]})
   const score=l*l/m+r*r/(d.length-m)
   if(!best||score>best.score)best={score,i,t,l:l/m*.12,r:r/(d.length-m)*.12}
  }
  if(!best)break
  const f=x=>x[best.i]<=best.t?best.l:best.r
  trees.push(f);res.forEach((v,j)=>res[j]=v-f(d[j].x))
 }
 return x=>({mu:base+trees.reduce((s,f)=>s+f(x),0)})
}
function scoresV(pairs){
 const m=avg(pairs.map(a=>a.y)),ss=avg(pairs.map(a=>(a.y-m)**2)),mse=avg(pairs.map(a=>(a.y-a.mu)**2))
 return {mae:avg(pairs.map(a=>Math.abs(a.y-a.mu))),rmse:Math.sqrt(mse),r2:ss?1-mse/ss:null}
}
function evaluateV(d,method,how,depth){
 const key=a=>how==='batch'?a.batch:how==='round'?a.no:a.key
 const keys=unique(d.map(key)).sort((a,b)=>typeof a==='number'?a-b:0)
 if(keys.length<2||keys.includes(''))fail('验证至少需要两组有效分组，批次列不能有空值')
 const count=Math.min(5,keys.length),pairs=[],effects=d[0].part.map(()=>0)
 for(let i=0;i<(how==='round'?1:count);i++){
  const test=r=>how==='round'?r.no===keys.at(-1):keys.indexOf(key(r))%count===i
  const tr=d.filter(a=>!test(a)),te=d.filter(test)
  if(tr.length<3||unique(tr.map(a=>a.y)).length<2)fail('验证折的训练数据过少或没有变化')
  const f=fitV(method,tr,depth),base=avg(tr.map(a=>a.y))
  te.forEach((a,k)=>{
   const pred=f(a.x);pairs.push({...pred,y:a.y,base,id:a.id,no:a.no})
   a.part.forEach(([start,end],j)=>{
    const x=a.x.slice();x.splice(start,end-start,...te[(k+Math.max(1,Math.floor(te.length/2)))%te.length].x.slice(start,end))
    effects[j]+=Math.abs(f(x).mu-a.y)-Math.abs(pred.mu-a.y)
   })
  })
 }
 const metrics=scoresV(pairs)
 if(!finite(metrics.mae))fail('数值尺度异常')
 return {...metrics,method,pairs,effects:effects.map(v=>v/pairs.length),base:avg(pairs.map(a=>Math.abs(a.base-a.y)))}
}
function predictView(){
 if(!P.x.length||!P.y.length)return designNeeded()
 const p=trained
 return line('模型预测',btn('下一轮推荐',"goV('next')"),'对比验证误差，试算指定配方。只使用已填写目标值且未标为失败的独立样本。')+
 box('训练与验证',form(label('预测指标',sel('outcome',P.y.map((f,i)=>[i,titleV(f)]),p?.j))+label('模型',sel('method',methods,p?.requested)))+
 more('高级设置 · 轮次、分组和参数',row(P.rounds.map(r=>`<label><input type="checkbox" name="trainR" value="${r.no}" ${!p||p.rounds.includes(r.no)?'checked':''}>第 ${r.no} 轮</label>`).join(''))+form(label('验证方式',sel('splitV',[['combo','按相同配方分组，最多 5 折'],['round','最后一轮作为独立验证集'],['batch','按来源批次分组']],p?.how))+label('梯度提升迭代次数',input('iters',p?.depth||30,'','number')))+note('同源样本请填写批次并按批次分组。留轮验证时只用较早轮次训练，验证后再使用选定的全部数据拟合试算模型。'))+
 row(btn('训练并验证','guard(trainV)','pri','predict')))+
 (p?modelPanel(p):note('至少需要 5 条有效样本及 3 种不同配方。按条件、批次或后续轮次检验泛化误差。'))
}
function trainV(){
 const j=+val('outcome'),requested=val('method'),how=val('splitV'),depth=integer(val('iters'),150,'迭代次数')
 const rs=P.rounds.filter(r=>document.querySelector('input[name=trainR][value="'+r.no+'"]').checked)
 const d=dataset(P,j,rs)
 if(d.length<5||unique(d.map(a=>a.key)).length<3)fail('需要至少 5 个有效样本及 3 种不同组合')
 if(d.length>1500)fail('浏览器端模型对比最多使用 1500 个样本，请选择部分轮次')
 if(P.x.some((_,j)=>rs.flatMap(r=>r.rows).filter(a=>!a.fail&&finite(a.y[+val('outcome')])).every(a=>+a.x[j]===+a.y[+val('outcome')])))fail('输入与目标完全相同，请检查数据泄漏')
 const scores=[],errors=[]
 for(const m of requested==='auto'?methods.slice(1).map(a=>a[0]):[requested]){
  try{if(m==='gp'&&unique(d.map(a=>a.key)).length>250)fail('超过 250 个组合');scores.push(evaluateV(d,m,how,depth))}catch(e){errors.push(methodName(m)+' · '+e.message)}
 }
 if(!scores.length)fail(errors.join(' / '))
 scores.sort((a,b)=>a.mae-b.mae)
 const best=scores[0],fit=fitV(best.method,d,depth)
 const record={training:d.map(a=>({round:a.no,id:a.id,x:a.x,y:a.y,batch:a.batch})),version:P.models.length+1,time:Date.now(),rounds:rs.map(r=>r.no),j,how,depth,requested,n:d.length,scores,errors}
 trained={...record,fit,d,best}
 P.models.push(record);if(rs.includes(R))R.reviewed=true;persistV();goV('predict',true)
}
function modelPanel(m){
 const b=m.best
 return box('模型 '+m.version+' · '+methodName(b.method)+' · '+titleV(P.y[m.j]),'<p>第 '+m.rounds.join('、')+' 轮 · '+m.n+' 条记录 · 按验证 MAE 从低到高排列</p>'+
 table(['模型','R²','MAE','RMSE','均值基准 MAE'],m.scores.map(s=>[methodName(s.method),fmt(s.r2),fmt(s.mae),fmt(s.rmse),fmt(s.base)]))+
 (m.errors.length?note(m.errors.join(' / '),true):'')+(b.mae>=b.base?note('验证误差未优于均值基准。仅供探索，请勿直接据此决策。',true):'')+
 '<div class="pair">'+scatterV(b.pairs)+importanceV(b.effects)+'</div>'+
 more('验证明细',table(['轮次','样本','实测','折外预测','绝对误差'],b.pairs.map(a=>[a.no,esc(a.id),fmt(a.y),fmt(a.mu),fmt(Math.abs(a.mu-a.y))]))))+
 box('试算新配方',form(P.x.map((f,i)=>label(titleV(f),f.type==='类别'?sel('try'+i,splitFields(f.list)):input('try'+i,(+f.lo+ +f.hi)/2,'','number'))).join(''))+
 row(btn('单点预测','guard(()=>tryV(0))','pri')+btn('预测全部可行点','guard(()=>tryV(2))'))+
 more('批量预测 · 粘贴或选择表格',label('按因素顺序排列，每行一组，无需表头','<textarea id="batchTry"></textarea>')+'<input type="file" accept=".csv,.tsv,.xlsx" onchange="guard(()=>batchInput(this.files[0]))">'+btn('批量预测','guard(()=>tryV(1))'))+'<div id="trials"></div>')
}
async function batchInput(f){
 const rows=/xlsx$/i.test(f.name)?await excel(await f.arrayBuffer()):csvParse(await f.text())
 if(rows[0].every((v,i)=>[P.x[i]?.name,P.x[i]&&titleV(P.x[i])].includes(v)))rows.shift()
 $('batchTry').value=rows.map(r=>r.join('\t')).join('\n')
}
function tryV(mode){
 const m=trained,space=mode===2?searchSpace(designProfile(P)):null
 const list=space?space.all.map(space.decode):mode?csvParse(val('batchTry')).filter(r=>r.some(Boolean)):[P.x.map((f,i)=>val('try'+i))]
 if(!list.length||list.length>10000)fail('请提供 1–10000 行')
 const range=m.d[0].x.map((_,j)=>[Math.min(...m.d.map(a=>a.x[j])),Math.max(...m.d.map(a=>a.x[j]))])
 const res=list.map(values=>{
  if(values.length!==P.x.length)fail('请核对输入列数')
  const {x,outside}=coordinates(P,values)
  const flag=outside||x.some((v,j)=>v<range[j][0]||v>range[j][1])
  return {values,...m.fit(x),flag:flag?'外推风险':'范围内'}
 })
 m.trials=[P.x.map(titleV).concat([titleV(P.y[m.j]),'σ','95%下界','95%上界','范围']),...res.map(a=>[...a.values,a.mu,a.sd??'',a.sd==null?'':a.mu-1.96*a.sd,a.sd==null?'':a.mu+1.96*a.sd,a.flag])]
 $('trials').innerHTML=note('共 '+list.length+' 组，显示前 50 组。仅高斯过程提供平均响应的约 95% 区间。逐列检查范围，仍需验证组合可行性。')+table(m.trials[0],m.trials.slice(1,51).map(r=>r.map((v,i)=>i<P.x.length||i===r.length-1?esc(v):fmt(v))))+btn('下载全部预测',"saveFile('预测.csv',csv(trained.trials))")
 if(space)mountMap('trials',res.map(a=>({...a,score:a.mu})),space)
}
function scatterV(pairs){
 const vals=pairs.flatMap(a=>[a.mu,a.y]),lo=Math.min(...vals),hi=Math.max(...vals),s=x=>180*(x-lo)/(hi-lo||1)
 return `<div><h3>实测值与验证预测</h3><svg viewBox="0 0 270 235" class="chart"><path d="M48 12V192H240M48 192L228 12" fill="none" stroke="#91aaba"/>${pairs.map(a=>`<circle cx="${48+s(a.y)}" cy="${192-s(a.mu)}" r="3.5" fill="#078173" opacity=".7"><title>${esc(a.id)}　${fmt(a.y)} → ${fmt(a.mu)}</title></circle>`).join('')}<text x="5" y="16">${fmt(hi)}</text><text x="5" y="196">${fmt(lo)}</text><text x="103" y="220">实测值</text><text x="205" y="211">${fmt(hi)}</text><text x="4" y="102">预测</text></svg></div>`
}
function importanceV(values){
 const max=Math.max(1e-9,...values.map(Math.abs))
 return '<div><h3>变量重要性</h3><p>验证折中轮换单个因素后，MAE 的变化。负值表示误差下降，不能据此推断因果。</p>'+values.map((v,j)=>`<div class="bar">${esc(P.x[j].name)}<i style="width:${Math.abs(v)*100/max}%;background:${v<0?'#bc7820':'#067e71'}"></i>${fmt(v)}</div>`).join('')+'</div>'
}
