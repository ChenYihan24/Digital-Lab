// Import choices live only in the preview until the user confirms a new project.
function startPractice(){
 const records=[['独立样本编号','批次','实验轮次','葡萄糖浓度 (g/L)','细胞活率 (%)']]
 // Same fixed, synthetic observations as the group meeting workbook.
 const values=[64.6,63.8,75.6,78.1,86.1,85.4,94.2,92.5,86,85.6,72.6,67.7,68.9,65.6,80.1,78.5,91.1,88.3,92.9,90.3,84.4,86.1,72.1,76.6,63.2,62.6,82,79.8,91.6,91.1,94.2,94.9,86.1,82.8,74.1,73.5,64.2,62.7,77,80,86.8,86.8,91.6,92.4,85.3,87,72.6,74.3,65.4,63.8,74.5,80.8,86.8,88.7,93.5,92.6,84.7,86.3,70.8,77]
 values.forEach((v,i)=>records.push(['S'+String(i+1).padStart(3,'0'),'B0'+(1+Math.floor(i/12)),1,[0.5,1,1.5,2,3,4.5][Math.floor(i/2)%6],v]))
 directStart()
 const text=csv(records),name='葡萄糖与细胞活率（模拟）.csv'
 pending={direct:true,goal:'train',practice:true,at:0,data:csvParse(text),file:new Blob(['\ufeff'+text],{type:'text/csv'}),name}
 go(0)
}
function importOptions(){
 const sel=pending.goal==='train'
 return '<div class="form setup"><label>项目名称<input id="quickName" value="'+esc(pending.title??pending.name.replace(/\.[^.]+$/,''))+'" oninput="pending.title=this.value"></label>'+
 '<label>你希望用这份表做什么？<select id="quickMode" onchange="pending.goal=this.value;showImportHint()"><option value="stats" '+(!sel?'selected':'')+'>统计与绘图</option><option value="train" '+(sel?'selected':'')+'>训练预测模型</option></select></label></div><div id="importHint">'+importHint()+'</div>'
}
function showImportHint(){$('importHint').innerHTML=importHint()}
function importHint(){
 return note(pending.goal==='train'?'下一步核对独立编号、验证分组、输入 X 和目标 Y。可选数值回归或类别预测。':'下一步核对分组和测量指标。配对数据还需指定个体与时间列。')
}
function trainingMap(head){
 const common=infer(head,[])
 let grouped=false
 return head.map((name,i)=>{
  if(common[i]==='id')return 'id'
  if(!grouped&&/^(实验批次|批次|批次编号|batch|batch[ _-]?id)$/i.test(name)){grouped=true;return 'g'}
  if(head.includes('葡萄糖浓度 (g/L)')&&head.includes('细胞活率 (%)')){
   if(name==='葡萄糖浓度 (g/L)')return 'x'
   if(name==='细胞活率 (%)')return 'y'
  }
  return '-'
 })
}
function mappingHint(){
 const missing=[['id','独立编号'],['x','输入 X'],['y','目标 Y']].filter(([k])=>!roles.includes(k)).map(a=>a[1])
 if(missing.length)return note('待指定用途：'+missing.join('、')+'。只把预测时已知的数值设为 X，其他列可忽略。',true)
 const group=col('g')
 return note('输入 X　'+xs().map(i=>esc(h[i])).join('、')+'　 →　目标 Y　'+esc(h[col('y')])+'　 ·　'+(group<0?'未分组，将按独立编号验证。':'按「'+esc(h[group])+'」分组验证。'),group<0)
}
function refreshRoles(){
 // Keep focus and scroll position, including when using Tab to edit units.
 if(page!==3||!$('roleTable')?.querySelectorAll)return go(3)
 $('roleTable').querySelectorAll('select').forEach((el,i)=>el.value=roles[i])
 if($('mappingHint'))$('mappingHint').innerHTML=mappingHint()
 const c=document.querySelector('#content input[type=checkbox]')
 if(c)c.checked=false
}
function stepGuide(i){
 if(i===0&&stage===5||i===3&&!book&&!rows.length)
  return guideLine(['选择表格','核对字段','分析结果'],0,pending?'核对表头后创建项目，原表会作为附件保留。':'选择表格后，可直接建统计或预测项目。')
 if(!book||stage||![0,2,3,4,5,7].includes(i))return ''
 const train=profile.mode==='train',plan=profile.mode==='plan'
 const steps=[profile.schema?'选择表格':'准备模板','核对字段',train?'训练验证':'统计绘图',train?'试算与报告':'导出结果']
 let at=0,tip='',action=''
 if(i===2){tip=plan?'检查组合和重复次数，下载后再记录测量结果。':'可下载空表记录数据，已有结果可直接导入。'}
 else if(i===3){
  at=rows.length&&!pending?1:0
  tip=pending?'核对文件和表头，再确认导入。':!rows.length?'选择填好的结果表，保留原有列名和单位。':train?'核对每列的用途和单位，确认后检查数据质量。':'核对分组、测量指标和配对关系，再查看统计图。'
 }else if(!rows.length){tip='准备好结果表后，导入本轮数据。';if(i===0)return '';action=link('导入表格',3,true)}
 else if(i===0){
  if(!train){at=1;tip='可以复核字段，或直接查看分组结果。';action=link('核对字段',3)}
  else if(result){at=3;tip='验证已完成，可以查看报告并记录本轮结论。';action=link('查看报告',7,true)}
  else if(!confirmed){at=1;tip='检查输入、目标和分组，确认本轮实验单位。';action=link('核对字段',3,true)}
  else {at=2;tip='检查数据质量并设定验证标准。';action=link('智能分析',4,true)}
 }else if(!train){at=i===7?3:2;tip='在图下方下载图片和统计表，或回到工作台记录本轮结论。';action=link('记录结论',0)}
 else if(result){at=i===4?2:3;tip=passed()?'验证达标。可在观测范围内试算，仍需独立实验验证。':'验证未达标。请检查分组和误差，暂不试算。';action=i===7?link('记录结论',0):link('查看报告',7)}
 else{at=2;tip='先核对质控结果，再设定验证标准。';if(i!==4)action=link('去验证',4,true)}
 return guideLine(steps,at,tip,action)
}
function guideLine(steps,at,tip,action=''){
 return '<section class="route" aria-label="本轮操作指南"><ol>'+steps.map((s,j)=>'<li '+(at===j?'aria-current="step"':'')+'><b>'+(j+1)+'</b>'+s+'</li>').join('')+'</ol><div><span>'+tip+'</span>'+action+'</div></section>'
}
