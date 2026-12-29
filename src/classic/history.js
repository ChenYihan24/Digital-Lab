function words(s){
 let a=String(s).toLowerCase().match(/[a-z0-9]+|[\u3400-\u9fff]+/g)||[]
 return a.flatMap(v=>/^[a-z0-9]/.test(v)||v.length<2?[v]:Array.from(v.slice(1),(_,i)=>v.slice(i,i+2)))
}
function nearest(query,docs){
 let tokens=docs.map(d=>words(d.text)),df=new Map()
 for(let a of tokens)for(let t of new Set(a))df.set(t,(df.get(t)||0)+1)
 function vec(a){
  let m=new Map(),norm=0
  for(let t of a)m.set(t,(m.get(t)||0)+1)
  for(let [t,n] of m){let w=(1+Math.log(n))*(1+Math.log((1+docs.length)/(1+(df.get(t)||0))));m.set(t,w);norm+=w*w}
  return [m,Math.sqrt(norm)||1]
 }
 const [q,n]=vec(words(query))
 return tokens.map((a,i)=>{
  let [v,k]=vec(a),score=0,terms=[]
  for(let [t,w] of v)if(q.has(t)){score+=w*q.get(t);terms.push(t)}
  return {...docs[i],score:score/(n*k),terms}
 }).filter(d=>d.score>0).sort((a,b)=>b.score-a.score).slice(0,6)
}
function searchBox(){
 return card('本机历史检索与实验建议','<p>用 TF-IDF 和余弦相似度检索项目问题、指标、表头与轮次笔记，按规则生成核对建议。相似度只表示文字重合程度，无法证明实验结论。不会上传文件。</p>'+
 row('<input id="query" aria-label="搜索历史实验" placeholder="输入问题、指标或实验条件" value="'+esc(current()?.goal||profile?.question||'')+'" onkeydown="if(event.key===\'Enter\')searchLab()">'+button('检索历史','searchLab()',true))+'<div id="hits"></div>')
}
function suggestFromHistory(hits){
 const ranked=hits.filter(d=>d.r.next.trim()).slice(0,3)
 if(!ranked.length)return note('相关记录中没有下一步计划，暂时无法从历史计划中推荐。')
 const options=new Map()
 for(const d of ranked){
  const key=d.r.next.trim(),item=options.get(key)||{key,weight:0,refs:[]}
  item.weight+=d.score;item.refs.push(d.b.profile.name+' / '+d.r.label)
  options.set(key,item)
 }
 const best=[...options.values()].sort((a,b)=>b.weight-a.weight)[0]
 return note('<b>优先复核的历史计划</b><p>'+esc(best.key)+'</p>来源　'+esc(best.refs.join('、'))+'<br>按最近邻的文本相似度加权排序，最多采用 3 条有计划的记录。请先确认前提、对照和失败记录。')
}
function searchLab(){
 const query=$('query').value.trim()
 if(!query)return toast('请输入检索内容')
 const docs=books.flatMap((b,i)=>b.rounds.flatMap((r,j)=>r===current()?[]:[{i,j,b,r,text:[b.profile.name,b.profile.question,b.profile.outputs,...r.h,r.goal,r.finding,r.next].join(' ')}]))
 let hits=nearest(query,docs)
 $('hits').innerHTML=hits.length?suggestFromHistory(hits)+hits.map(({b,r,i,j,terms})=>{
  const common=h.filter(x=>r.h.includes(x)),changed=common.filter(v=>units[h.indexOf(v)]!==r.units[r.h.indexOf(v)])
  let tips=[]
  if(changed.length)tips.push('先核对单位差异：'+changed.join('、'))
  if(!common.length&&rows.length)tips.push('没有同名列，请先建立指标对应关系。')
  if(r.next)tips.push('检查当时提出的计划是否仍适用：'+r.next)
  if(/失败|异常|不稳定|偏差/.test(r.finding))tips.push('该轮记录过异常。复查原始文件、批次和对照后再决定是否复用。')
  if(!r.finding)tips.push('该轮没有结论记录，请先回看数据。')
  if(!tips.length)tips.push('对照两轮的独立样本定义和分组，优先在独立批次核验历史观察。')
  return '<article><h3>'+esc(b.profile.name+' / '+r.label)+'</h3><small>匹配词　'+esc(terms.slice(0,8).join('、'))+'</small><p>'+esc(r.goal||b.profile.question)+'</p><p>历史记录　'+esc(r.finding||'暂无结论')+'</p>'+note(tips.map(esc).join('<br>'))+button('查看该轮','enter(books['+i+'],'+j+',0)')+'</article>'
 }).join(''):note('没有找到其他相关轮次。可以缩短关键词，或补充历史实验记录。')
}
