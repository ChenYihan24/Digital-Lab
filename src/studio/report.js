function byCombo(list,j=0){
 const groups=new Map()
 for(const a of list){
  if(a.fail||!finite(a.y[j]))continue
  const key=JSON.stringify(a.x.length?a.x:[a.c])
  if(!groups.has(key))groups.set(key,{x:a.x,values:[],key,c:a.c})
  groups.get(key).values.push(+a.y[j])
 }
 return [...groups.values()].map(g=>({...g,n:g.values.length,mean:avg(g.values)}))
}
function backtest(p,r){
 const results=[]
 for(const a of r.plan)for(const pred of a.preds){
  const j=pred.j,g=byCombo(r.rows,j).find(g=>g.key===JSON.stringify(a.values))
  if(!g)continue
  const error=Math.abs(g.mean-pred.mu)
  results.push([r.no,a.values.join(' / '),titleV(p.y[j]),fmt(pred.mu),fmt(pred.sd),fmt(g.mean),fmt(error),error<=1.96*pred.sd?'是':'否'])
 }
 return results
}
function progressV(){
 const y=P.y[0],rows=allRows(),done=rows.filter(complete),failed=rows.filter(a=>a.fail).length
 const groups=byCombo(rows),best=y?groups.sort((a,b)=>utility(y,b.mean)-utility(y,a.mean))[0]:null
 const checks=P.rounds.flatMap(r=>backtest(P,r))
 let record=-Infinity
 const trend=P.rounds.map(r=>{
  const a=byCombo(r.rows).sort((a,b)=>utility(y,b.mean)-utility(y,a.mean))[0],old=record
  if(a)record=Math.max(record,utility(y,a.mean))
  const test=checks.filter(v=>v[0]===r.no&&v[2]===titleV(y))
  return [r.no,r.rows.filter(complete).length+'/'+r.rows.length,fmt(a?.mean),a&&finite(old)?fmt(record-old):'—',fmt(avg(test.map(v=>+v[6]))),fmt(avg(test.map(v=>+v[4]))),test.length?test.filter(v=>v[7]==='是').length+'/'+test.length:'—']
 })
 const hints=[],stop=P.stop||{}
 if(rows.length-failed>done.length)hints.push('尚有 '+(rows.length-done.length-failed)+' 个样本未完成，请先核对缺失值。')
 if(failed)hints.push('保留了 '+failed+' 条失败记录，未计入训练与均值。')
 if(trend.length>=3&&trend.slice(-2).every(a=>finite(a[3])&&+a[3]<=Number(stop.min||0)))hints.push('连续两轮改善未超过 '+(stop.min||0)+'，可考虑复验或暂停。')
 if(best&&finite(stop.target)&&(y.dir==='near'?Math.abs(best.mean-y.goal)<=+stop.target:utility(y,best.mean)>=utility(y,+stop.target)))hints.push('主指标已达到设定目标，建议独立确认。')
 if(finite(stop.limit)&&rows.length>=+stop.limit*.9)hints.push('样本预算已用或预排至少 90%。')
 const o=P.proposal
 if(o?.rule==='ei'&&finite(stop.ei)&&o.points.length&&Math.max(...o.points.map(a=>a.score))<=+stop.ei)hints.push('待确认方案中的最高期望改进已低于阈值。')
 if(o&&o.rule!=='cover'&&finite(stop.sd)&&o.points.every(a=>a.sd<=+stop.sd))hints.push('推荐点首个指标的 σ 均已达到所设上限。')
 if(!hints.length)hints.push(best?'可在同一测量标准下复验当前最佳条件，或继续探索未测区域。':'先定义实验因素并记录实测值。')
 return {y,groups,rows,done,best,failed,trend,hints,checks}
}
function overviewV(report=false){
 const a=progressV(),[t,k]=actionFor(P,R),v=P.models.at(-1),latest=v?.scores[0]
 const stat=(t,s)=>'<div><small>'+esc(t)+'</small><strong>'+esc(s)+'</strong></div>'
 const best=a.best?'按独立样本均值比较，最佳条件为 '+(a.best.x.map((x,i)=>P.x[i].name+' '+x).join('、')||a.best.c)+'，n = '+a.best.n+'。':'尚无有效主指标读数。'
 const body=`<section class="summary"><div class="line"><h2>第 ${R.no} 轮 · ${esc(P.name)}</h2>${report?'':btn(t,"goV('"+k+"')",'pri','arrow')}</div><div class="metrics">${stat('实验轮次',P.rounds.length)}${stat('已测条件 · 主指标',a.groups.length)}${stat('完整样本 / 已登记',a.done.length+' / '+a.rows.length)}${stat(a.y?'最佳 '+titleV(a.y):'最佳值',fmt(a.best?.mean))}</div><p>${esc(best)}</p>${report?'':row(btn('录入实验结果',"goV('records')",'','records')+btn('模型预测',"goV('predict')",'','predict')+btn('下一轮推荐',"goV('next')",'','next'))}</section>`
 return line(report?'项目报告':'项目概览',report?btn('打印 / 保存 PDF','window.print()','pri'):btn('项目报告',"goV('report')",'','report'),P.purpose||P.description)+body+
 box('轮次进展 · 实测与原预测',table(['轮次','完成 / 登记','本轮最佳','历史改善','原预测 MAE','平均 σ','均值区间覆盖'],a.trend.map(r=>[report?r[0]:btn('第 '+r[0]+' 轮',`openProject(projects.indexOf(P),'records',${r[0]})`,'text'),...r.slice(1)]))+'<p>改善按主指标目标方向计算。原预测固定于方案确认时，按相同配方的实测均值核对。σ 为平均响应的模型标准差，约 95% 区间尚未外部校准。</p>'+
 (a.checks.length?(report?'': '<details><summary>查看历史预测明细</summary>')+table(['轮次','配方','指标','原预测','σ','实测','绝对误差','落在区间'],a.checks.map(r=>r.map(esc)))+(report?'':'</details>'):'')+
 (latest?note('最近验证 · 版本 '+v.version+' · '+methodName(latest.method)+' · '+titleV(P.y[v.j])+' · MAE '+fmt(latest.mae)+'。验证结果对应保存时的数据。'):'') )+
 box('进度提醒与建议','<ul>'+a.hints.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>',report?'':btn('设置停止参考值',"goV('settings')",'text'))+
 (report?box('实验设计与实测汇总',table(['输入因素','范围或水平'],P.x.map(f=>[esc(titleV(f)),esc(f.type==='类别'?f.list:f.lo+' – '+f.hi)]))+table(['指标','条件','独立样本数','均值','标准差'],P.y.flatMap((f,j)=>byCombo(a.rows,j).map(g=>[esc(titleV(f)),esc(g.x.join(' / ')||g.c),g.n,fmt(g.mean),fmt(dev(g.values))]))))+box('轮次记录',P.rounds.map(r=>'<h3>第 '+r.no+' 轮</h3><p>'+esc(r.note||'尚未填写')+'</p>').join(''))+modelHistory()+more('可选 AI 解读 · 仅发送汇总',enginePanel('summary')+engineButtons('summary','生成文字解读','guard(aiReport)')+'<p id="interpret"></p>'):'')
}
function reportView(){return overviewV(true)}
async function aiReport(){
 const a=progressV(),summary=JSON.stringify({指标:P.y[0]?.name,轮次数据:a.trend.slice(-8),列名:['轮次','样本进度','本轮最佳','改善','MAE','平均σ','覆盖'],提示:a.hints})
 const v=await askModel('summary','summary',summary)
 $('interpret').textContent=v?.explanation||a.hints.join(' ')
}
function modelHistory(){
 return box('已保存的模型验证',P.models.length?table(['版本','训练范围','验证','指标','模型','MAE','RMSE','R²'],P.models.slice().reverse().flatMap(v=>v.scores.map(s=>[v.version,esc(v.rounds.join('、')),esc(({round:'留轮',batch:'批次',combo:'配方'})[v.how]),esc(titleV(P.y[v.j])),methodName(s.method),fmt(s.mae),fmt(s.rmse),fmt(s.r2)]))):note('尚无模型验证记录。'))
}
let currentStats
function statsView(){
 const c=chartState,j=c.y
 if(!P.y.length)return designNeeded()
 const values=P.rounds.flatMap(r=>r.rows.filter(a=>!a.fail).map(a=>['R'+r.no+'-'+a.id,c.by==='round'?'第 '+r.no+' 轮':c.by==='group'?a.x.join(' / ')||a.c:c.by==='batch'?a.batch||'未填写':a.x[+c.by]||'未填写',String(a.y[j]??'')]))
 const action=btn('已核对第 '+R.no+' 轮，前往推荐',"R.reviewed=true;persistV();goV('next')",'pri')
 const bar=form(label('指标',sel('sy',P.y.map((f,i)=>[i,titleV(f)]),j,"chartState.y=+this.value;goV('stats')"))+label('分组',sel('sg',[['round','按轮次'],['group','按配方'],['batch','按批次'],...P.x.map((f,i)=>[i,f.name])],c.by,"chartState.by=this.value;goV('stats')"))+label('图形',sel('st',[['dots','散点与均值 ± SD'],['box','箱线图']],c.style,"chartState.style=this.value;goV('stats')")))
 if(!values.length)return note('请先录入结果')+btn('实验记录',"goV('records')")
 const title=titleV(P.y[j]),a=analyse(['编号','分组',title],values,['id','group','measure'])
 const svg=plotSVG(a.series.slice(0,35),{title,style:c.style,x:'分组',y:title},false)
 const head=['组别','指标','n','缺失','均值','标准差','中位数']
 currentStats={svg,csv:csv([head,...a.summary.map(r=>r.map(x=>typeof x==='number'?fmt(x):x))])}
 return line('数据分析',action,'汇总所有轮次，失败记录不参与统计。样本内多次读数先汇总为一个值。')+box('分布与差异',bar+(svg?'<div class="scroll plot">'+svg+'</div>':note('所选指标尚无数值'))+(a.series.length>35?note('图中展示前 35 组，完整结果见表格。'):'')+row((svg?btn('下载 SVG',"saveFile('统计图.svg',new Blob([currentStats.svg],{type:'image/svg+xml'}))"):'')+btn('导出统计表',"saveFile('汇总.csv',currentStats.csv)")))+box('描述统计',table(head,a.summary.map(r=>r.map((v,i)=>i<2?esc(v):fmt(v)))))
}
function settingsView(){
 const stop=P.stop||{}
 return line('项目设置',btn('备份整个项目',"saveFile(P.name+'.dlab.json',JSON.stringify({format:'DL1.0',project:P}))",'pri','down'))+
 box('存储与迁移',note('项目保存在当前浏览器。备份包含内嵌附件和最近 6 个版本，未加密。本地引用仅保存路径、预览和特征。重新打开需再次选择原文件夹。')+label('重新关联本地目录','<input type="file" webkitdirectory multiple onchange="reconnect(this.files)">')+row(btn('从备份导入副本','historyImport()')+btn('复制为空白项目',"register({...clone(P),name:P.name+' · 副本',active:1,rounds:[emptyRound(1)],models:[],history:[],proposal:null})")))+
 box('停止参考值',form([['target','主指标目标值（接近模式填容差）'],['min','连续两轮最小改善量'],['ei','推荐最高 EI 阈值'],['sd','推荐最大 σ 阈值'],['limit','样本预算上限']].map(([k,t])=>label(t,input('stop'+k,stop[k]||'','选填','number',`onchange="P.stop||={};P.stop.${k}=this.value;persistV()"`))).join(''))+note('只提供提示，不自动停止实验。'))+
 box('最近版本',P.history.length?table(['时间','修改前状态','操作'],P.history.map((d,i)=>[dateOf(d.time),esc(d.reason),btn('恢复为副本','recoverSnap('+i+')')])):note('重要修改前自动建立快照。'))+modelHistory()
}
function recoverSnap(i){const p=clone(P.history[i].data);p.name+=' · 已恢复';p.history=[];register(p)}
function validateV(p){
 if(!p||typeof p.name!=='string'||!p.name||!Array.isArray(p.rounds)||!p.rounds.length||!Array.isArray(p.history)||!Array.isArray(p.models)||!Array.isArray(p.x)||!Array.isArray(p.y))fail('项目数据不完整')
 integer(p.repeat,50,'重复');integer(p.reads,5000,'读数')
 if(!Array.isArray(p.types)||p.history.length>6)fail('备份的类型或版本记录无效')
 for(const m of p.models)if(!Number.isInteger(m.version)||!Array.isArray(m.scores)||!p.y[m.j]||!m.rounds.every(Number.isInteger))fail('模型记录无效')
 for(const a of p.x.concat(p.y))if(!a||typeof a.name!=='string')fail('字段无效')
 if(p.proposal){
  const o=p.proposal
  if(!Number.isInteger(o.no)||!Number.isInteger(o.reps)||o.reps<=0||!Array.isArray(o.points)||!o.points.length||o.points.some(a=>!Array.isArray(a.values)||a.values.length!==p.x.length||!Array.isArray(a.preds)||a.preds.some(v=>!p.y[v.j])))fail('待确认方案格式错误')
 }
 for(const r of p.rounds){
  integer(r.no,9999,'轮次');if(!Number.isInteger(r.no)||![r.rows,r.files,r.plan].every(Array.isArray))fail('轮次数据损坏')
  for(const a of r.rows)if(typeof a.id!=='string'||!a.id||!Array.isArray(a.x)||!Array.isArray(a.y)||a.x.length!==p.x.length||a.y.length!==p.y.length||!Array.isArray(a.measures))fail('样本字段不一致')
 }
 if(unique(p.rounds.map(r=>r.no)).length!==p.rounds.length)fail('轮次重复')
 return p
}
async function restoreV(f){
 const v=JSON.parse((await f.text()).replace(/^\ufeff/,''))
 if(v.format==='DL3')return migrate(v)
 if(v.format!=='DL1.0')fail('请使用 Digital Lab 项目备份')
 const p=validateV(v.project);p.history.forEach(h=>validateV({...h.data,history:[]}));register(p)
}
function migrate(b){
 const p=blank(),f=b.profile
 p.name=f.name+' · 迁移';p.purpose=f.question;p.repeat=f.times||f.perCondition||1;p.reads=f.readings||1
 let xs=splitFields(f.features),ys=splitFields(f.outputs)
 const first=b.rounds.find(r=>r.rows.length)
 if(f.mode==='plan'){
  const s=searchSpace(f);xs=s.factors.map(g=>g.name);p.x=s.factors.map(g=>({...xDef(g.name),type:'类别',list:g.values.join(',')}));p.exclude=f.exclude;p.control=f.reference
 }else if(first){
  const keys=roles=>first.h.filter((v,i)=>roles.includes(first.roles[i]))
  xs=keys(['x','group','time']);ys=keys(['y','measure'])
  p.x=xs.map(v=>inferred(v,b.rounds.flatMap(r=>r.rows.map(a=>a[r.h.indexOf(v)]))))
 }else p.x=xs.map(x=>xDef(x))
 p.y=ys.map(y=>yDef(y));p.rounds=b.rounds.map((v,i)=>{
  const r=emptyRound(i+1);r.note=[v.label,v.goal,v.finding,v.next].filter(Boolean).join('\n')
  r.files=v.files.map(t=>({...t,id:t.sample,kind:'旧版附件'}))
  v.rows.forEach((row,k)=>{
   const value=key=>row[v.h.indexOf(key)]||''
   const a=sample(p,r,xs.map(value),value('组合编号')||value(f.group)||'C'+(k+1),value('独立重复序号')||1)
   a.id=row[v.roles.indexOf('id')]||a.id;a.batch=value(f.batch);a.y=ys.map(value);a.note=JSON.stringify(Object.fromEntries(v.h.map((key,i)=>[key,row[i]])));r.rows.push(a)
  });return r
 })
 p.legacy=clone(b);p.repeat=Math.min(Number(p.repeat)||1,50);p.reads=Math.min(Number(p.reads)||1,5000);register(validateV(p));toast('已复制原始记录，完整旧版配置随备份保留。请核对指标与范围。')
}
