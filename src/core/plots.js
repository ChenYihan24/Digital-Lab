function analyse(head,data,map,order=''){
 const find=k=>map.indexOf(k),all=k=>map.flatMap((v,i)=>v===k?[i]:[])
 const id=find('id'),sub=find('subject'),time=find('time'),groups=all('group'),metrics=all('measure')
 if(!metrics.length)throw Error('请至少指定一个测量指标')
 if((sub<0)!==(time<0))throw Error('请同时选择个体编号和配对条件或时间。若不配对，请将两列都改为忽略或分组因素。')
 const paired=sub>=0,seen=new Set(),bins=new Map(),times=new Set()
 const rank=splitFields(order)
 const compare=(a,b)=>((rank.indexOf(a)+1||Infinity)-(rank.indexOf(b)+1||Infinity))||a.localeCompare(b,'zh-CN',{numeric:true})
 data.forEach((r,i)=>{
  const keys=groups.map(j=>r[j]),t=paired?r[time]:'',s=paired?r[sub]:id>=0?r[id]:String(i+1)
  if(!s||keys.includes('')||paired&&!t)throw Error('数据第 '+(i+1)+' 行缺少编号、组别或时间')
  const key=JSON.stringify(keys),obs=paired?JSON.stringify([key,s,t]):s
  if(seen.has(obs))throw Error('数据第 '+(i+1)+' 行编号重复，请先汇总技术重复或核对配对设置')
  seen.add(obs);times.add(t)
  if(!bins.has(key))bins.set(key,{name:keys.map((v,k)=>head[groups[k]]+'='+v).join(' · '),points:new Map()})
  let bin=bins.get(key)
  if(!bin.points.has(t))bin.points.set(t,new Map())
  for(let j of metrics)if(r[j]!==''&&!Number.isFinite(+r[j]))throw Error('请检查第 '+(i+1)+' 行「'+head[j]+'」的数字格式')
  bin.points.get(t).set(s,r)
 })
 const levels=[...times].sort(compare),series=[],summary=[],diff=[],missing=[]
 if(bins.size*levels.length*metrics.length>20000)throw Error("分层过多，请减少指标或检查时间列")
 const stats=a=>{
  let n=a.length,m=a.reduce((s,v)=>s+v,0)/n,b=[...a].sort((x,y)=>x-y)
  return [n,m,n>1?Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(n-1)):NaN,n?(b[(n-1)>>1]+b[n>>1])/2:NaN]
 }
 if(bins.size>250)throw Error('超过 250 个分组，请检查因素列')
 for(const bin of [...bins.values()].sort((a,b)=>compare(a.name,b.name))){
  const people=new Set([...bin.points.values()].flatMap(m=>[...m.keys()]))
  for(let j of metrics){
   let first
   for(let t of levels){
    const obs=bin.points.get(t)||new Map(),points=new Map()
    for(let [s,r] of obs)if(r[j]!=='')points.set(s,+r[j])
    let [n,m,sd,med]=stats([...points.values()])
    const name=[bin.name,t].filter(Boolean).join(' · ')||'全部'
    summary.push([name,head[j],n,paired?people.size-n:obs.size-n,m,sd,med])
    if(paired&&n<people.size){
     const ids=[]
     for(const s of people)if(!points.has(s)){
      ids.push(s)
      if(ids.length===8)break
     }
     missing.push({name,metric:head[j],count:people.size-n,ids})
    }
    series.push({j,name,bin:bin.name,t,points,m,sd})
    if(!first)first=points
    else{
     let d=[...points].filter(([s])=>first.has(s)).map(([s,v])=>v-first.get(s))
     diff.push([bin.name||'全部',head[j],t+' − '+levels[0],d.length,people.size-d.length,...stats(d).slice(1)])
    }
   }
  }
 }
 return {paired,levels,series,summary,diff,metrics,missing}
}
const palette=['#087d73','#416ab3','#bc632b','#8259a9','#538341','#ba4566']
function plotSVG(series,opts,paired){
 const line=paired&&!['dots','box'].includes(opts.style),n=series.length,w=Math.max(740,130*n+145),height=480
 const values=series.flatMap(s=>[...s.points.values(),s.m-s.sd,s.m+s.sd]).filter(Number.isFinite)
 if(!values.length)return ''
 const min=Math.min(...values),max=Math.max(...values),pad=(max-min)*.09||Math.abs(min)*.1||1,low=min-pad,high=max+pad
 const X=i=>96+(i+.5)*(w-130)/n,Y=v=>332-266*(v-low)/(high-low)
 let svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+height+'" viewBox="0 0 '+w+' 480" font-family="Arial, Microsoft YaHei, sans-serif" font-size="13" fill="#213a4c"><rect width="100%" height="100%" fill="white"/>'
 const txt=(x,y,s,a='middle')=>'<text text-anchor="'+a+'" x="'+x+'" y="'+y+'">'+esc(s)+'</text>'
 const path=(d,c,z=1)=>'<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+z+'"/>'
 svg+=txt(w/2,28,opts.title)+txt(w/2,458,opts.x)+'<g transform="translate(18 200) rotate(-90)">'+txt(0,0,opts.y)+'</g>'
 for(let k=0;k<=5;k++){
  const y=332-k*266/5
  svg+=path('M96 '+y+'H'+(w-34),'#dbe4ea')+txt(87,y+4,Number((low+k*(high-low)/5).toPrecision(4)),'end')
 }
 svg+=path('M96 66V332H'+(w-34),'#415467',1.5)
 let prev=null
 series.forEach((s,i)=>{
  const x=X(i),c=opts.color==='mono'?palette[0]:palette[i%6]
  if(line&&prev&&prev.bin===s.bin)for(let [id,v] of s.points)if(prev.points.has(id))svg+=path('M'+X(i-1)+' '+Y(prev.points.get(id))+'L'+x+' '+Y(v),'#b8c7d0')
  prev=s
  let k=0
  for(let [,v] of s.points){
   const dx=line||s.points.size===1?0:((k++*17+13)%47)-23
   svg+='<circle cx="'+(x+dx)+'" cy="'+Y(v)+'" r="4.4" fill="'+c+'" opacity=".72"><title>'+esc(s.name)+' · '+v+'</title></circle>'
  }
  if(opts.style==='box'&&s.points.size){
   const b=[...s.points.values()].sort((a,b)=>a-b)
   const q=p=>{let f=p*(b.length-1),i=Math.floor(f);return b[i]+(b[Math.ceil(f)]-b[i])*(f-i)}
   const top=Y(q(.75)),bottom=Y(q(.25))
   svg+=path('M'+x+' '+Y(b[0])+'V'+Y(b[b.length-1])+'m-8 0h16M'+(x-8)+' '+Y(b[0])+'h16',c,1.5)
   svg+='<rect x="'+(x-26)+'" y="'+top+'" width="52" height="'+(bottom-top)+'" fill="'+c+'" fill-opacity=".12" stroke="'+c+'"/>'
   svg+=path('M'+(x-26)+' '+Y(q(.5))+'h52','#162f40',2.4)
  }else if(s.points.size){
   if(Number.isFinite(s.sd))svg+=path('M'+x+' '+Y(s.m-s.sd)+'V'+Y(s.m+s.sd)+'m-7 0h14M'+(x-7)+' '+Y(s.m-s.sd)+'h14','#253d51',1.6)
   svg+=path('M'+(x-15)+' '+Y(s.m)+'h30','#162f40',3)
  }
  let chars=Array.from(s.name)
  for(let z=0;z<Math.min(4,Math.ceil(chars.length/9));z++)svg+=txt(x,354+z*17,chars.slice(z*9,z*9+9).join('')+(z===3&&chars.length>36?'…':''))
  svg+=txt(x,429,'n = '+s.points.size)
 })
 return svg+'</svg>'
}
function setPlot(k,v){current().chart[k]=v;if(k==='metric')delete current().chart.y;persist();go(page)}
function chartArea(a){
 let opts=current().chart,j=a.metrics.includes(+opts.metric)?+opts.metric:a.metrics[0]
 const series=a.series.filter(s=>s.j===j)
 let field=(k,n,val)=>'<label>'+n+' <input value="'+esc(opts[k]??val)+'" onchange="setPlot(\''+k+'\',this.value)"></label>'
 const title=opts.title??project,x=opts.x??(a.paired?h[col('time')]:'实验条件'),y=opts.y??(h[j]+(units[j]&&!h[j].includes(units[j])?' ('+units[j]+')':''))
 const svg=series.length<=40?plotSVG(series,{...opts,title,x,y},a.paired):''
 return card('科研绘图',row('<label>指标 <select onchange="setPlot(\'metric\',this.value)">'+a.metrics.map(i=>'<option value="'+i+'" '+(i===j?'selected':'')+'>'+esc(h[i])+'</option>').join('')+'</select></label>'+
 button(opts.style==='box'?'显示均值和 SD':'箱线图',"setPlot('style','"+(opts.style==='box'?'dots':'box')+"')")+
 (a.paired&&opts.style!=='box'?button(opts.style==='dots'?'连接同一个体':'隐藏连线',"setPlot('style','"+(opts.style==='dots'?'lines':'dots')+"')"):'')+
 button('切换配色',"setPlot('color','"+(opts.color==='mono'?'multi':'mono')+"')"))+
 '<details><summary>编辑标题、坐标与条件顺序</summary><div class="form">'+field('title','图标题',title)+field('x','横轴',x)+field('y','纵轴',y)+field('order',a.paired?'时间顺序，首项为参照（逗号分隔）':'组名顺序，使用下表完整组名（逗号分隔）','')+'</div></details>'+
 (svg?'<div class="scroll" id="figure">'+svg+'</div><p>圆点为观测值。'+(opts.style==='box'?'箱体为第 25–75 百分位，横线为中位数，须为最小至最大值。':'横线为均值，误差线为样本标准差。')+(a.paired&& !['box','dots'].includes(opts.style)?'连线仅连接同层相邻条件下的同一个体，横轴按类别等距排列。':'')+'</p>'+row(button('下载 SVG',"downloadPlot('svg')",true)+button('高清 PNG',"downloadPlot('png')")+button('打印 / PDF','window.print()')):note('最多绘制 40 个条件且须有有效数值，完整数据可导出。')))
}
function downloadPlot(type){
 const el=$('figure').querySelector('svg'),svg=new XMLSerializer().serializeToString(el)
 if(type==='svg')return saveFile(project+'.svg',svg)
 const img=new Image(),canvas=document.createElement('canvas')
 img.onload=()=>{
  let scale=Math.min(3,12000/img.width)
  canvas.width=img.width*scale;canvas.height=img.height*scale
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
  let a=document.createElement('a');a.href=canvas.toDataURL();a.download=project+'.png';a.click()
 }
 img.onerror=()=>toast('绘图失败，请导出 SVG')
 img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
}
function statsTables(a){
 const display=v=>typeof v==='number'?Number.isFinite(v)?Number(v.toPrecision(7)):'—':v
 return [['条件','指标','有效 n','缺失','均值','样本 SD','中位数'],...a.summary.map(r=>r.map(display)),...(a.paired?[[],['组别','指标','个体内差值','完整配对','未配对','平均差','差值 SD','中位差'],...a.diff.map(r=>r.map(display))]:[])]
}
function statsPage(){
 try{
  let a=analyse(h,rows,roles,current().chart.order),t=statsTables(a)
  const ignored=h.filter((v,j)=>roles[j]==='-'&&/浓度|时间|剂量|dose|time|batch|批次|供体|条件/i.test(v)&&new Set(rows.map(r=>r[j])).size>1)
  return (ignored.length?note('以下列包含多个取值且未分层，请确认是否可以合并。'+esc(ignored.join('、')),true):'')+
  (col('id')<0&&!a.paired?note('未指定编号，n 按行计。请先确认没有技术重复。',true):'')+
  chartArea(a)+card('按条件汇总',missingNotice(a)+table(t[0],t.slice(1,1+a.summary.length).map(r=>r.map(esc)))+
  (a.paired?note('参照条件为 '+esc(a.levels[0])+'。按各组所有个体计算缺失，每次比较只保留两端均有值的个体。不同组别之间不连线。')+table(t[a.summary.length+2],t.slice(a.summary.length+3).map(r=>r.map(esc))):'')+
  note('仅作描述性比较，不推断统计显著性。')+row(button('下载统计 CSV','saveFile(project+\'.csv\',csv(statsTables(analyse(h,rows,roles,current().chart.order))))',true)+link('修改字段',3)+link('检索历史与建议',6)))
 }catch(e){return card('检查数据',note(esc(e.message),true)+link('修改字段',3))}
}
function missingNotice(a){
 if(!a.missing.length)return ''
 const lines=a.missing.slice(0,5).map(m=>esc(m.name)+' · '+esc(m.metric)+'　缺少读数：'+m.ids.map(esc).join('、')+(m.count>m.ids.length?' 等 '+m.count+' 个个体':''))
 if(a.missing.length>5)lines.push('还有 '+(a.missing.length-5)+' 项，请对照下表和原始文件。')
 return note('<strong>请核对未配对记录</strong><br>'+lines.join('<br>')+'<br>缺失值不按零处理，其他时间点的有效读数仍参与各自的汇总。',true)
}
