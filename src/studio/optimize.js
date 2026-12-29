let mapState
const designNeeded=()=>box('先完善实验设计',note('请添加输入因素和测量指标。')+row(btn('定义变量',"goV('design')",'pri')+btn('导入数据','sheetStart()')))
const strategies=[['ei','期望改进 · EI'],['sd','最大后验方差'],['mean','预测最优'],['ucb','置信上界 · UCB'],['cover','均匀探索 · Maximin']]
function optView(){
 if(!P.x.length||!P.y.length)return designNeeded()
 const p=designProfile(P),has=validRows().length>0
 let s
 try{s=searchSpace(p)}catch(e){return note(e.message,true)+btn('调整实验设计',"goV('design')")}
 return line('下一轮推荐',btn('实验设计',"goV('design')"),'可行网格 '+s.all.length+' 点 · '+s.factors.map(f=>f.values.length).join(' × ')+' · 累计使用全部轮次')+
 box('生成候选方案',form(label('实验条件数量',input('sizeV','',has?'默认 3':'推荐 '+designBudget(s),'number'))+label('独立重复数',input('repsV',P.repeat,'','number'))+label('选点策略',sel('ruleV',has?strategies:[strategies.at(-1)]))+label('优化目标',sel('objV',P.y.map((y,j)=>[j,titleV(y)]).concat(P.y.length>1?[['weight','多目标 · 加权综合评分'],['pareto','多目标 · Pareto 前沿']]:[]))))+
 more('高级设置 · 约束、成本和探索强度',form(label('每个独立样本成本',input('costV','','不限制','number'))+label('本轮总预算',input('cashV','','不限制','number'))+label('UCB 探索权重 κ',input('kappa',1,'','number')))+label('必选对照或复验配方，每行一个完整组合',`<textarea id="forcedV">${esc(has?'':P.control)}</textarea>`)+label('本轮额外排除组合','<textarea id="omitV"></textarea>')+
 '<p>每行按因素顺序填写，逗号分隔。已测试或待测配方仅在显式指定时复验。成本按统一单价估算。</p>')+
 more('实际搜索网格与推荐规则',s.factors.map(f=>'<p>'+esc(f.name)+'　'+esc(f.values.join('、'))+'</p>').join('')+note('首轮以中心或对照为起点，贪心最大化最近距离。后续按独立样本聚合，采用 Matérn 5/2 高斯过程。无重复时噪声标准差假定为组合均值标准差的 10%。未校正批次效应。多目标按实测范围归一化，EI 分别计算后加权，Pareto 按预测均值筛选。'))+
 row(btn('生成并预览','guard(proposeV)','pri','next')+btn('录入历史数据',"goV('records')")))+
 '<div id="offer">'+(P.proposal?offerV(P.proposal):'')+'</div>'
}
function utility(y,m){return y.dir==='near'?-Math.abs(m-num(y.goal)):y.dir==='min'?-m:m}
const phi=z=>Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)
function normalCdf(z){
 const t=1/(1+.2316419*Math.abs(z)),q=phi(z)*t*(.31938153+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))))
 return z>=0?1-q:q
}
function expected(y,m,sd,best){
 if(sd<1e-12)return Math.max(0,utility(y,m)-best)
 if(y.dir!=='near'){
  const delta=utility(y,m)-best,z=delta/sd
  return Math.max(0,delta*normalCdf(z)+sd*phi(z))
 }
 const g=+y.goal,a=(g+best-m)/sd,b=(g-m)/sd,c=(g-best-m)/sd
 return Math.max(0,(m-g-best)*(normalCdf(b)-normalCdf(a))+(g-best-m)*(normalCdf(c)-normalCdf(b))+sd*(phi(a)+phi(c)-2*phi(b)))
}
function paretoV(list){
 const front=[],dominates=(a,b)=>a.u.every((v,i)=>v>=b.u[i])&&a.u.some((v,i)=>v>b.u[i])
 for(const a of list){
  if(front.some(b=>dominates(b,a)))continue
  for(let i=front.length-1;i>=0;i--)if(dominates(a,front[i]))front.splice(i,1)
  front.push(a)
 }
 return front
}
function buildOffer(p,opts){
 const {rule,obj,forced,omit,reps,kappa,cost,cash}=opts
 const space=searchSpace({...designProfile(p),exclude:[p.exclude,omit].filter(Boolean).join('\n')})
 const last=p.rounds.at(-1),no=last.rows.length?last.no+1:last.no
 const seen=new Map()
 for(const a of allRows(p)){
  const r=space.encode(a.x)
  if(!r.includes(-1))seen.set(r.join(),a.fail?'失败':a.y.some(finite)?'已测':'待测')
 }
 const strategy=rule==='cover',multi=['pareto','weight'].includes(obj),idx=multi?p.y.map((_,j)=>j):[+obj]
 const models=strategy?[]:idx.map(j=>{
  const y=p.y[j],d=dataset(p,j,p.rounds)
  if(unique(d.map(a=>a.key)).length<3)fail(y.name+' 需要至少 3 个已测组合，可先用均匀探索')
  const means=new Map()
  d.forEach(a=>{if(!means.has(a.key))means.set(a.key,[]);means.get(a.key).push(a.y)})
  const arr=[...means.values()].map(v=>utility(y,avg(v)))
  const best=Math.max(...arr),min=Math.min(...arr)
  return {j,y,fit:fitGP(d),best,min,span:multi?best-min||1:1,w:multi?+y.weight:1,noise:d.length===means.size}
 })
 const weights=models.reduce((v,m)=>v+m.w,0)
 if(!strategy&&!weights)fail('至少需要一个正权重')
 const all=space.all.map(r=>{
  const values=space.decode(r),key=r.join(),state=seen.get(key)||'未测'
  if(strategy)return {r,values,state,key,preds:[],score:0}
  const {x}=coordinates(p,values),preds=models.map(m=>({j:m.j,...m.fit(x)}))
  const u=models.map((m,i)=>utility(m.y,preds[i].mu))
  const score=models.reduce((s,m,i)=>{
   const {mu,sd}=preds[i],v=rule==='sd'?sd:rule==='ei'?expected(m.y,mu,sd,m.best):u[i]-(multi?m.min:0)+(rule==='ucb'?kappa*sd:0)
   return s+v*m.w/m.span/weights
  },0)
  return {r,values,state,key,preds,score,u,mu:preds[0].mu,sd:preds[0].sd}
 })
 const picked=[]
 for(const line of forced.split('\n').filter(t=>t.trim())){
  const key=space.encode(splitFields(line)).join(),point=all.find(a=>a.key===key)
  if(!point||picked.includes(point))fail('必选配方重复、已排除或不在网格内')
  point.fixed=true;picked.push(point)
 }
 let pool=all.filter(a=>!seen.has(a.key)&&!picked.includes(a))
 const cap=Math.min(250,pool.length+picked.length,Math.floor(5000/reps))
 if(!cap)fail('没有未测组合，请指定复验条件或调整范围')
 const n=integer(opts.count||Math.min(cap,Math.max(picked.length,seen.size?3:designBudget(space))),cap,'实验条件数量')
 if(n<picked.length)fail('组合数量小于必选组合数')
 if(cash!==''&&(!(num(cost)>0)||num(cash)<n*reps*num(cost)))fail('请核对单位成本，当前方案超过预算或缺少单价')
 if(strategy){
  const anchors=all.filter(a=>seen.has(a.key)).concat(picked)
  const update=t=>{for(const a of pool)a.near=Math.min(a.near??Infinity,space.dist(a.r,t.r))}
  if(anchors.length)anchors.forEach(update)
  else{
   const center=a=>a.r.reduce((s,v,i)=>s+((space.factors[i].scaled?.[v]??.5)-.5)**2,0)
   pool.sort((a,b)=>center(a)-center(b));const first=pool.shift();picked.push(first);update(first)
  }
  while(picked.length<n){
   let index=0;pool.forEach((a,i)=>{if(a.near>pool[index].near)index=i})
   const point=pool.splice(index,1)[0];point.score=Math.sqrt(point.near);picked.push(point);update(point)
  }
  pool.forEach(a=>a.score=Math.sqrt(a.near))
 }else{
  if(obj==='pareto'){
   if(pool.length>3000)fail('Pareto 筛选最多 3000 点，请加大步长')
   pool=paretoV(pool);pool.forEach(a=>a.front=true)
  }
  pool.sort((a,b)=>b.score-a.score)
  picked.push(...pool.slice(0,n-picked.length))
 }
 if(!picked.length)fail('没有可行组合')
 picked.forEach((a,i)=>a.rank=i+1)
 const target=models.map(m=>titleV(m.y)).join('、')
 const offer={no,reps,points:clone(picked),rule,obj,requested:n,target,opts,time:Date.now(),noise:models.some(m=>m.noise),cost:cost!==''?picked.length*reps*num(cost):null}
 return {offer,all,space,front:pool.filter(a=>a.front)}
}
function proposeV(){
 checkDef(P,true)
 const opts={rule:val('ruleV'),obj:val('objV'),forced:val('forcedV'),omit:val('omitV'),reps:integer(val('repsV'),50,'独立重复'),count:val('sizeV'),cash:val('cashV'),cost:val('costV'),kappa:num(val('kappa'))}
 if(!finite(opts.kappa)||opts.kappa<0||opts.cost!==''&&num(opts.cost)<0)fail('探索权重和成本不能为负')
 proposalState=buildOffer(P,opts)
 if(P.proposal)snapshot('重新生成候选方案');P.proposal=proposalState.offer;persistV()
 showOffer()
}
function showOffer(){
 $('offer').innerHTML=offerV(P.proposal)+'<div id="optMap"></div>'
 if(P.proposal.rule!=='cover')mountMap('optMap',proposalState.all,proposalState.space,true)
 $('offer').scrollIntoView({behavior:'smooth',block:'start'})
}
const predCells=a=>a.preds.flatMap(v=>[fmt(v.mu),fmt(v.sd),fmt(v.mu-1.96*v.sd)+' – '+fmt(v.mu+1.96*v.sd)])
function offerV(o){
 const state=proposalState?.offer===o?proposalState:null
 const head=['序号',...P.x.map(titleV),...o.points[0].preds.flatMap(v=>[titleV(P.y[v.j]),'σ','约 95% 区间']),'选点分数','来源']
 const make=(a,i)=>[i+1,...a.values.map(esc),...predCells(a),fmt(a.score),a.fixed?'必选':a.front?'Pareto':'推荐']
 return box('第 '+o.no+' 轮 · 待确认',note(strategies.find(x=>x[0]===o.rule)?.[1]+' · '+o.points.length+' 组 × '+o.reps+' 次独立重复，共 '+o.reps*o.points.length+' 个样本'+(o.cost!=null?'，预估成本 '+fmt(o.cost):''))+
 (o.noise?note('部分指标没有独立重复。σ 为模型估计的平均响应不确定性，区间未经外部校准。',true):'')+
 (o.points.length<o.requested?note('非支配组合不足，已按实际前沿数量缩减。',true):'')+
 table(head,o.points.map(make))+(o.rule==='cover'?note('首轮按网格覆盖选点。初始点与必选点不参与间距比较。'):note('σ 为平均响应的后验标准差，约 95% 区间未校准。按分数依次取点，建议核对可行性。'))+row(btn('确认并启动第 '+o.no+' 轮','guard(acceptOffer)','pri')+btn('下载候选方案','exportOffer(false)')+(state?btn('导出全空间分数','exportOffer(true)'):'')+btn('取消方案',"P.proposal=null;proposalState=null;persistV();goV('next')",'text'))+
 (state?.front.length?more('全部 Pareto 前沿 · 勾选后更新方案',table(['选择',...head],state.front.map((a,i)=>[`<input type="checkbox" name="front" value="${i}" ${a.rank?'checked':''}>`,...make(a,i)]))+btn('应用前沿选择','guard(pickFront)')):'')+
 (state?more('按选点分数查看候选点 · 前 100 条',table(['状态',...head],state.all.slice().sort((a,b)=>b.score-a.score).slice(0,100).map((a,i)=>[a.state,...make(a,i)]))):note('已保留上次生成的待确认方案。重新生成可以查看完整搜索空间。')))
}
function pickFront(){
 const o=P.proposal,picked=o.points.filter(a=>a.fixed).concat([...document.querySelectorAll('[name=front]:checked')].map(e=>proposalState.front[+e.value]))
 if(!picked.length||picked.length>o.requested)fail('请选择至少 1 组且不超过计划数量')
 o.points=clone(picked);proposalState.all.forEach(a=>a.rank=o.points.findIndex(p=>p.key===a.key)+1)
 if(o.cost!=null)o.cost=picked.length*o.reps*num(o.opts.cost)
 persistV();showOffer()
}
function exportOffer(full){
 const o=P.proposal
 saveFile('R'+o.no+'-候选.csv',csv([['顺序','状态',...P.x.map(titleV),...o.points[0].preds.flatMap(v=>[titleV(P.y[v.j]),'σ','95%下界','95%上界']),'分数'],...(full?proposalState.all:o.points).map(a=>[o.points.findIndex(v=>v.key===a.key)+1||'',a.state,...a.values,...a.preds.flatMap(p=>[p.mu,p.sd,p.mu-1.96*p.sd,p.mu+1.96*p.sd]),a.score])]))
}
function acceptOffer(){
 const o=P.proposal;if(!o)return
 if(!o.points.length||o.points.length*o.reps>5000)fail('请重新生成候选方案')
 let r=P.rounds.at(-1)
 if(r.no>o.no||r.no===o.no&&r.rows.length)fail('轮次已变化，请重新生成')
 snapshot('确认第 '+o.no+' 轮方案')
 if(r.no!==o.no){r=emptyRound(o.no);P.rounds.push(r)}
 r.plan=clone(o.points);r.method=o.rule;r.origin={time:o.time,options:o.opts,trained:P.rounds.filter(v=>v!==r).map(v=>v.no)}
 for(let k=1;k<=o.reps;k++)r.plan.forEach((a,i)=>r.rows.push(sample(P,r,a.values.slice(),'C'+(i+1),k)))
 P.proposal=null;P.active=r.no;R=r;resetViews();persistV();goV('records')
}
function mountMap(id,items,space,opt=false){
 mapState={items,space,opt}
 const factors=P.x.map((f,i)=>[i,f.name])
 $(id).insertAdjacentHTML('beforeend','<h3>搜索空间切片</h3>'+form(label('着色',sel('mapWhat',[['mu','预测值'],...(items[0].sd!=null?[['sd','不确定性 σ']]:[]),...(opt?[['score','推荐优先级']]:[])],opt?'score':'mu','drawMap()'))+
 label('横轴',sel('mapX',factors,0,'drawMap()'))+label('纵轴',sel('mapY',[[-1,'固定其余因素'],...factors],factors.length>1?1:-1,'drawMap()')))+
 '<div id="slices"></div><div id="mapCanvas"></div>')
 drawMap()
}
function drawMap(){
 const {items,space}=mapState,x=+val('mapX'),y=+val('mapY'),k=val('mapWhat'),f=space.factors
 const fix=f.map((a,i)=>+val('slide'+i)||0)
 $('slices').innerHTML=form(f.map((a,i)=>i===x||i===y?'':label(a.name+' · '+a.values[fix[i]],input('slide'+i,fix[i],'','range',`min="0" max="${a.values.length-1}" onchange="drawMap()"`))).join(''))
 const target=$('mapCanvas')
 if(x===y){target.innerHTML=note('请选择两个不同的坐标轴');return}
 const candidates=items.filter(a=>a.values.every((v,i)=>i===x||i===y||v===f[i].values[fix[i]]))
 if(!candidates.length){target.innerHTML=note('此切片没有可行组合');return}
 const vals=candidates.map(a=>a[k]),lo=Math.min(...vals),hi=Math.max(...vals)
 const A=f[x].values,B=y<0?['']:f[y].values.slice().reverse(),map=new Map(candidates.map(a=>[JSON.stringify([a.values[x],a.values[y]||'']),a]))
 if(A.length*B.length>1800){target.innerHTML=note('切片超过 1800 点，请缩小网格或导出完整数据。');return}
 const done=new Set(validRows().map(a=>JSON.stringify(a.x))),pending=new Set(allRows().map(a=>JSON.stringify(a.x)))
 target.innerHTML='<p>浅 → 深　'+fmt(lo)+' 至 '+fmt(hi)+'　·　实 = 已测　待 = 待测　# = 建议序号。多目标时展示首个指标的预测值与 σ。</p>'+table([y<0?'':f[y].name,...A],B.map(v=>[esc(v),...A.map(u=>{
  const a=map.get(JSON.stringify([u,v]));if(!a)return '—'
  const z=(a[k]-lo)/(hi-lo||1),id=JSON.stringify(a.values),tag=a.rank?'#'+a.rank:done.has(id)?'实':pending.has(id)?'待':''
  return `<span title="${esc(a.values.join(' / '))}　${fmt(a[k])}" style="display:block;padding:8px;text-align:center;color:${z>.55?'white':'#133d46'};background:hsl(174 55% ${95-z*70}%)">${tag} ${fmt(a[k])}</span>`
 })]),'heat')
}
