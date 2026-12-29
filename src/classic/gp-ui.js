// Project-level settings stay immutable. A confirmed batch belongs to its own round.
function activeDesign(){
 const selection=current()?.selection
 if(profile.mode!=='plan'||!selection)return profile
 return {...profile,selection,iteration:String(book.active+1),budget:String(selection.length)}
}
function quickSpace(){
 draft={...initial('plan','other'),design:'maximin',outputs:'评分',name:'配方探索',levels:''}
 stage=2;go(0);$('d_levels')?.focus?.()
}
function planSettings(p){
 return '<section class="spaceSetup"><label>搜索空间 · 每行一个因素<textarea rows="4" id="d_levels" oninput="changeDraft(\'levels\',this.value)" placeholder="温度 (℃)：20..40&#10;时间 (min)：5..25@5&#10;材料：A,B,C">'+esc(p.levels)+'</textarea></label>'+
 '<p>范围写作 20..40，默认等距取点。指定步长可写 20..40@5，或用逗号列出可选值。总计最多 10000 个候选点。</p>'+
 '<div class="form">'+designMethod(p)+field('budget','首轮组合数（选填）','留空由系统建议','number')+field('reference','首轮必选对照（选填）','按因素顺序填写网格中的值')+field('exclude','排除组合（选填，每行一组）','按因素顺序填写，例如 20,5,A','area')+'</div></section>'
}
function designMethod(p,check=false){
 return '<label>首轮选点方法<select onchange="'+(check?'draft.design=this.value;go(0)':'changeDraft(\'design\',this.value)')+'"><option value="maximin" '+(p.design==='maximin'?'selected':'')+'>系统推荐 · 最大最小距离</option><option value="legacy" '+(p.design!=='maximin'?'selected':'')+'>原有方法 · 从首个可行点开始</option></select></label>'
}
function planReview(p,plan,preview){
 const later=!!p.selection
 const first=p.design==='maximin'?'优先从数值范围中心附近开始':'从首个可行点开始'
 const title=later?'第 '+p.iteration+' 轮 · 已确认组合':'首轮候选条件'
 return '<h2>'+title+'</h2>'+(preview?'<div class="form">'+designMethod(p,true)+'</div>':'')+
 '<p>网格 '+plan.grid.join(' × ')+'，可行 '+plan.available+' 组。本轮选取 <b>'+plan.picked.length+'</b> 组，每组 '+esc(p.times)+' 个独立重复。</p>'+
 (later?note(esc(current().goal)):'<p>'+(p.reference?'从必选对照开始':first)+'，每次选离已选集合最远的点，再打乱执行顺序。'+(Number.isFinite(plan.spacing)?'归一化最小间距 '+fmt(plan.spacing)+'。':'')+'</p>'+
 '<details><summary>查看实际水平和选点规则</summary>'+searchSpace(p).factors.map(f=>'<p>'+esc(f.name)+'　'+esc(f.values.join('、'))+'</p>').join('')+
 '<p>自动范围每个因素最多取 11 个等距水平，步长模式从下限递增至不超过上限。数值缩放到 0–1，类别不同记距离 1。使用贪心近似，不保证全局最优。默认组合数取因素数的两倍加一，至少 4 组，候选足够时留出后续选点。可按预算修改。</p></details>')
}
function gpPractice(){
 const p={...initial('plan','other'),design:'maximin',name:'配方探索 · 模拟数据',levels:'因素 A：0..10\n因素 B：0..10',outputs:'评分',times:'2',budget:'7'}
 const [head,...data]=templateRows(p)
 data.forEach(r=>{
  const a=+r[5],b=+r[6]
  r[1]='演示';r[2]='1';r[7]=String(90-.7*(a-7)**2-.5*(b-3)**2+(r[4]===1?-1:1))
 })
 const rr={...fresh(),source:'模拟数据 · 7 个组合，14 个独立样本',h:head,rows:data.map(r=>r.map(String)),roles:['id','-','-','group','-','-','-','measure'],units:head.map(()=>'' )}
 newBook(p,[rr],0,5)
}
let gpSession=null
function gpPage(){
 gpSession=null
 if(!rows.length)return card('准备本轮结果','<p>先在本轮记录表填写实际测量值，保留因素、样本编号及指标列，再导入数据中心。至少需要 3 个不同组合。</p>'+row(link('查看本轮模板',2)+link('导入本轮结果',3,true)))
 const outputs=splitFields(profile.outputs)
 return card('高斯过程 · 下一轮选点','<p>使用第 1 至 '+(book.active+1)+' 轮的独立样本，估计每个可行组合的平均响应和不确定性。请先核对跨轮单位、批次可比性及样本独立性。</p>'+
 '<div class="form gpControls"><label>优化指标<select id="gpMetric" onchange="gpRefresh()">'+outputs.map(o=>'<option>'+esc(o)+'</option>').join('')+'</select></label>'+
 '<label>目标方向<select id="gpDir" onchange="gpRefresh()"><option value="max">越大越好</option><option value="min">越小越好</option><option value="near">接近目标值</option></select></label>'+
 '<label id="gpAim" hidden>目标值<input id="gpGoal" type="number" step="any" oninput="gpRefresh()"></label>'+
 '<label>选点偏好<select id="gpWeight" onchange="gpRefresh()"><option value="1">平衡 · κ = 1</option><option value="2">偏探索 · κ = 2</option><option value="0">只看预测 · κ = 0</option></select></label>'+
 '<label>新增组合数<input id="gpCount" type="number" min="1" max="30" step="1" placeholder="默认 3，最多 30" oninput="gpRefresh()"></label></div>'+
 '<div id="gpOutput" aria-live="polite"></div>')
}
const gpNum=x=>Number.isFinite(x)?Number(x.toPrecision(5)):'—'
function gpRefresh(){
 const out=$('gpOutput'),target=$('gpMetric').value,dir=$('gpDir').value,goal=$('gpGoal').value,k=+$('gpWeight').value
 $('gpAim').hidden=dir!=='near'
 try{
  pack()
  const model=gpSession?.model.target===target?gpSession.model:gpPosterior(profile,book.rounds.slice(0,book.active+1),target)
  const cap=Math.min(30,model.free,Math.floor(5000/(+profile.times*Number(profile.readings||1))))
  const count=$('gpCount').value||Math.min(3,cap)
  if(model.free)integer(count,cap,'新增组合数')
  const chosen=model.free?gpBatch(model,dir,goal,k,count,+profile.times):[]
  const rule=(dir==='near'?'接近 '+goal:dir==='min'?'越小越好':'越大越好')+' · κ = '+k
  gpSession={model,chosen,rule,page:0}
  const maxSD=model.all.reduce((s,a)=>Math.max(s,a.sd),0)
  const next=book.active===book.rounds.length-1
  const summary='已测 '+model.n+' 组　·　未测 '+model.free+' 组　·　最大不确定性 σ '+gpNum(maxSD)
  out.innerHTML='<p class="gpSummary">'+summary+'</p>'+
   (model.skipped?note(model.skipped+' 个样本缺少本指标，已跳过。缺结果的组合不重复推荐。',true):'')+
   (model.n<6||!model.df?note((model.n<6?'已测组合较少，排序可能对新数据敏感。':'')+(!model.df?'没有独立重复可估计噪声，暂用组合均值标准差的 10% 作为噪声标准差。':''),true):'')+
   (chosen.length?'<h3>第 '+(book.active+2)+' 轮建议 · '+chosen.length*Number(profile.times)+' 个独立样本</h3>'+
   '<p>σ 是模型对平均响应的后验标准差，与指标同单位。区间越宽，估计越不确定。区间未做外部校准，单次实验波动可能更大。</p>'+
   gpTable(chosen,true)+row(next?button('确认方案并新建第 '+(book.active+2)+' 轮','gpConfirm()',true)+button('下载待验证模板','gpTemplate()'):link('回到最新轮次',0))+
   (next?'':'<p>这是历史轮次的回看。请在时间线选择最新轮次后确认新方案。</p>'):note('当前网格没有未测组合。可核对缺失结果，或复制问卷调整范围。'))+
   '<details class="gpMethod"><summary>推荐依据、模型假设与局限</summary><p>按组合取独立样本均值，噪声按样本数折减，重复较少时向合并方差收缩。采用 Matérn 5/2 核，从 5 个尺度中按边际似然选择，当前长度尺度 '+gpNum(model.length)+'。未校正批次效应，不建议混合不可比的批次。</p>'+
   '<p>按目标方向使用预测均值、负均值或负绝对偏差，再加上 κ 倍标准差。每选一点，按该点返回预测均值的假设更新剩余点的不确定性，减少集中选点。表格和导出显示本轮选点前的 σ，约 95% 区间为均值 ± 1.96σ。结果须经实验验证。</p></details>'+
   '<div class="topline"><h3>全部候选点 · '+model.all.length+'</h3>'+button('导出全部预测 CSV','gpExport()')+'</div>'+
   '<div class="row"><select aria-label="候选点排序" id="gpSort" onchange="gpList(0)"><option value="sd">不确定性从高到低</option><option value="high">预测值从高到低</option><option value="low">预测值从低到高</option><option value="grid">按网格顺序</option></select><select id="gpFilter" aria-label="测量状态" onchange="gpList(0)"><option value="">所有状态</option><option>未测</option><option>已测</option><option>缺结果</option></select></div><div id="gpList"></div>'
  gpList(0)
 }catch(e){gpSession=null;out.innerHTML=note(esc(e.message),true)+link('核对本轮数据',3)}
}
function gpTable(list,short){
 const {model,chosen}=gpSession
 const max=model.all.reduce((s,a)=>Math.max(s,a.sd),0)||1
 return '<div class="scroll gpTable">'+table([short?'顺序':'状态',...model.space.factors.map(f=>esc(f.name)),'预测均值','不确定性 σ','约 95% 区间',...(short?[]:['实测均值','样本数'])],list.map((a,i)=>{
  const rank=chosen.findIndex(c=>c.idx===a.idx)
  return [short?'#'+(i+1):rank>=0?'<b>建议 '+(rank+1)+'</b>':a.state,...a.values.map(esc),gpNum(a.mu),'<span class="sigma"><i style="width:'+Math.round(100*a.sd/max)+'%"></i></span>'+gpNum(a.sd),gpNum(a.mu-1.96*a.sd)+' ~ '+gpNum(a.mu+1.96*a.sd),...(short?[]:[gpNum(a.observed),a.n])]
 }))+'</div>'
}
function gpList(page){
 const sort=$('gpSort').value,filter=$('gpFilter').value
 const all=gpSession.model.all.filter(a=>!filter||a.state===filter)
 all.sort((a,b)=>sort==='grid'?a.idx-b.idx:sort==='low'?a.mu-b.mu:sort==='high'?b.mu-a.mu:b.sd-a.sd)
 const first=page*20,last=Math.min(first+20,all.length)
 $('gpList').innerHTML=all.length?gpTable(all.slice(first,last),false)+row((first?button('上一页','gpList('+(page-1)+')'):'')+'<span>'+(first+1)+'–'+last+' / '+all.length+'</span>'+(last<all.length?button('下一页','gpList('+(page+1)+')'):'')):'<p>没有匹配的候选点。</p>'
}
function gpExport(){
 const {model,chosen,rule}=gpSession
 saveFile('DigitalLab-R'+(book.active+2)+'-predictions.csv',csv([['候选点',...model.space.factors.map(f=>f.name),'指标','选点策略','状态','独立样本数','实测均值','预测均值','后验标准差','95%下界','95%上界','建议顺序'],...model.all.map(a=>[a.idx,...a.values,model.target,rule,a.state,a.n,a.observed??'',a.mu,a.sd,a.mu-1.96*a.sd,a.mu+1.96*a.sd,chosen.findIndex(c=>c.idx===a.idx)+1||''])]))
}
function gpTemplate(){
 const selection=gpSession.chosen.map(a=>a.values)
 const p={...profile,selection,iteration:String(book.active+2),budget:String(selection.length)}
 saveFile('DigitalLab-R'+p.iteration+'.csv',csv(Number(p.readings)>1?detailRows(p):templateRows(p)))
}
function gpConfirm(){
 if(!gpSession?.chosen.length||book.active!==book.rounds.length-1)return
 const {model,rule,chosen}=gpSession,label='第 '+(book.active+2)+' 轮'
 const selection=chosen.map(a=>a.values)
 if(book.rounds.some(r=>r.label===label))return toast('轮次名称已存在，请先核对时间线。')
 const goal='高斯过程 · '+model.target+' · '+rule+'。已测 '+model.n+' 组，以下为待验证方案。'
 const next=chosen.map((a,i)=>'#'+(i+1)+'　'+a.values.join(' / ')+'　预测 '+gpNum(a.mu)+'，σ '+gpNum(a.sd)).join('\n')
 current().next=[current().next,goal,next].filter(Boolean).join('\n')
 book.rounds.push({...fresh(),label,goal,selection})
 enter(book,book.rounds.length-1,2);persist()
}
