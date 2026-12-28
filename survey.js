let profile=null,draft=null,stage=0
const actionText={train:'建立分类或回归模型，按独立来源验证预测表现。',stats:'比较不同处理组的数值指标，查看分布与缺失情况。',plan:'还没有数据？从可行水平中选出第一轮测试条件。'}
const kindText={image:'图像特征表与独立标签',flow:'门控后导出的样本统计值',material:'配方、设备与性能指标',other:'自定义字段与结果'}
function chooseCards(opts,info,fn){
 return '<div class="choices">'+Object.keys(opts).map((key,i)=>'<button onclick="'+fn+'(\''+key+'\')"><small>0'+(i+1)+'　↗</small><strong>'+opts[key]+'</strong><span>'+info[key]+'</span></button>').join('')+'</div>'
}
function start(mode){draft={mode};stage=1;go(0)}
function selectKind(kind){draft=initial(draft.mode,kind);if(draft.mode==='plan')draft.design='maximin';stage=2;go(0)}
function changeDraft(k,v){
 draft[k]=v
 if(k==='readings'&&assistantDraft?.p===draft)assistantDraft.readingsEdited=true
 if(k==='perCondition'&&v&&!draft.conditions&&!draft.count){
  draft.conditions='1'
  $('d_conditions').value='1'
 }
 if(['levels','exclude','count','times','conditions','perCondition','blocks','readings','budget'].includes(k)){
  if(assistantDraft?.p===draft&&k!=='budget'&&k!=='readings'){
   assistantDraft.countEdited=true
   if($('countTip'))$('countTip').innerHTML=countHint(assistantDraft)
  }
  refreshRepeats()
 }
}
function repeatMessage(p){
 if(p.mode==='plan'&&(!p.levels||!p.times))return '请填写搜索空间和独立重复数。'
 try{
  const {k,n,batches,reads,count,paired}=repeatDesign(p)
  if(!count)return '例如，4 个条件 × 3 个独立重复 × 5 张图像，得到 12 个样本、60 条明细。'
  const steps=k?((batches>1?batches+' 批 × ':'')+k+' 个条件 × '+n+' 个独立重复 → '):''
  return steps+count+(paired?' 条配对或纵向记录':' 个样本')+' · '+count*reads+' 条明细'
 }catch(e){return e.message}
}
function refreshRepeats(){
 const status=$('repeatTotal')
 if(!status)return
 status.textContent=repeatMessage(draft)
 const total=$('d_count')
 if(total){
  const calc=!!draft.conditions&&!['paired','long'].includes(draft.structure)
  total.readOnly=calc
  if(calc){try{total.value=repeatDesign(draft).count}catch{total.value=''}}
  else total.value=draft.count||''
 }
}
function repeatFields(p){
 const plan=p.mode==='plan',paired=['paired','long'].includes(p.structure)
 let controls=plan?field('times','每个条件的独立重复数','例如 3','number'):paired?'':field('blocks','批次数','默认 1','number')+field('conditions','每批条件数','例如 4','number')+field('perCondition','每个条件的独立重复数','默认 1','number')
 controls+=field('readings',paired?'每个样本每个时点的图像或读数':'每个样本的图像或读数','默认 1','number')
 return '<fieldset class="repeatBox"><legend>重复与采集</legend><p>'+(paired?'同一个体在不同条件或时点各占一行，使用同一个体编号。':'同一条件下分别制备的样本分开计数。同一样本拍多张图或读数多次，仍算一个样本。')+'</p>'+
 '<div class="form">'+controls+'</div><output id="repeatTotal" aria-live="polite">'+esc(repeatMessage(p))+'</output>'+
 (plan?'':'<div class="form">'+field('count',paired?'样本与时点的总行数':'样本总行数','留空仅生成表头','number')+(paired?'':'<p>填写条件数后自动计算。各条件重复数不同时，留空前三项，直接填总行数。</p>')+'</div>')+'</fieldset>'
}
function field(k,title,placeholder='',type='text'){
 let attr=(type==='number'?' min="1" step="1" inputmode="numeric"':'')+' id="d_'+k+'" oninput="changeDraft(\''+k+'\',this.value)" placeholder="'+esc(placeholder)+'"'
 let val=draft[k]
 if(k==='count'&&draft.conditions&&!['paired','long'].includes(draft.structure)){
  attr+=' readonly'
  try{val=repeatDesign(draft).count}catch{val=''}
 }
 return '<label>'+title+(type==='area'?'<textarea rows="3"'+attr+'>'+esc(val)+'</textarea>':'<input type="'+type+'"'+attr+' value="'+esc(val)+'">') +fieldHelp(k)+'</label>'
}
function tips(p){
 return {image:'本版接收提取好的图像特征表。每行对应独立样本，使用明细表时，按样本编号汇总多个视野。干性标签应来自独立测定，不能由待验证特征反推。请按供体或批次决定验证分组。',flow:'使用 FlowJo 等软件导出的样本级统计表。建议记录母群、门控版本和有效事件数。药物与剂量共同决定组别时，请填写组合组名。原始 FCS 文件仅记录索引。',material:'每行代表一次独立制备。复测可用明细表汇总，保留原始文件索引。',other:'先定义一行代表什么，分清独立实验与重复测量。'}[p.kind]
}
function questionnaire(){
 if(stage===6)return assistantPanel()
 if(stage===1)return card('02　主要数据来自哪里？','<p>'+modes[draft.mode]+'　 /　下一步可以自由修改预填字段。</p>'+chooseCards(kinds,kindText,'selectKind')+button('返回选择目的','stage=0;draft=null;go(0)'))
 if(stage===3)return review(draft,true)
 if(stage===5)return dropZone(true)+(pending?button('返回工作台','stage=0;pending=null;go(0)'):'')
 let p=draft,isPlan=p.mode==='plan',train=p.mode==='train'
 return assistReview()+card((assistantDraft?.p===p?'项目问卷　':'03　')+modes[p.mode]+'　 /　'+kinds[p.kind],fieldGuide()+'<p>字段可直接修改。多项用逗号分隔，单位写在括号里。</p><div class="form">'+
 field('name','项目名称','给本次研究起一个名字')+field('question','希望解决什么问题？','描述研究问题')+
 (p.schema?'<div class="note">沿用已有表头　'+esc(JSON.parse(p.schema).join('、'))+'</div>':field('unit','一行代表什么独立实验单位？','如独立培养样本')+field('batch','同源样本按哪一列分组？','如供体编号或批次')+
 field('rounds','计划轮次（选填，可后续增加）','待定','number')+
 (isPlan?planSettings(p):
 
 (train?'<label>结果的类型<select id="targetType" onchange="draft.target=this.value"><option value="reg">数值 · 回归</option><option value="cls" '+(p.target==='cls'?'selected':'')+'>类别 · 分类</option></select>'+fieldHelp('target')+'</label>':field('group','需要比较哪一列的不同组别？','如药物组'))+
 field('features',train?'预测前可获得的数值特征':'附加条件（选填）','用逗号分隔'))+
 field('outputs',train?'一个独立测量的目标':'要记录的数值指标，可多列','输入名称和单位')+
 field('context','溯源字段（选填，默认不作输入）','如样品来源,文件名'))+'</div>'+(p.schema?'':structureFields(p)+repeatFields(p))+note(tips(p))+
 row((assistantDraft?.p===p?button('修改描述','backToDescription()'):button('上一步','stage=1;go(0)'))+button('预览项目与模板 →','previewProject()',true)+button('取消','stage=0;draft=null;go(0)')))
}
function previewProject(){
 try{
  for(let k of Object.keys(draft))draft[k]=draft[k].trim()
  if(draft.mode==='plan'){
   draft.name||='配方探索';draft.outputs||='评分';draft.question||='如何在预算内覆盖不同因素水平？';draft.times||='1'
  }
  if(!draft.name||!draft.question)throw Error('请填写项目名称和研究问题')
  structureCheck(draft);layout(draft);stage=3;go(0)
 }catch(e){toast(e.message)}
}
function hasDetail(p){
 return !p.schema&&(Number(p.readings)>1||!!p.conditions&&!['paired','long'].includes(p.structure))
}
function detailPreview(p,preview){
 if(!hasDetail(p))return ''
 const [cols,...raw]=detailRows(p)
 return '<section class="readingPreview"><h3>图像与读数明细</h3><p>'+esc(repeatMessage(p))+'。同一样本保持编号不变，每张图或每次读数单独一行。填写真实条件后，在本项目的数据中心导入。</p>'+
 '<details><summary>预览明细表</summary><div class="scroll">'+table(cols.map(esc),raw.slice(0,6).map(r=>r.map(esc)))+'</div></details>'+
 (preview?'':button('下载图像与读数明细 CSV','downloadDetails()',true))+'</section>'
}
function downloadDetails(){saveFile('DigitalLab-'+profile.mode+'-details.csv',csv(detailRows(activeDesign())))}
function review(p,preview=false){
 const {head,plan,count}=layout(p),sample=templateRows(p).slice(1,6)
 const details=metrics([['研究目的',modes[p.mode]],['数据来源',kinds[p.kind]],['计划轮次',esc(p.rounds||'待定')],['模板行数',count||'仅表头']])
 return card((preview?(assistantDraft?.p===p?'第 3 步　确认项目 · ':'04　确认项目 · '):'')+esc(p.name),'<p>'+esc(p.question)+'</p><div class="compact">'+details+'</div>'+note(tips(p))+
 (plan?planReview(p,plan,preview)+
 (!p.selection&&plan.missed.length?'<details><summary>本轮未覆盖 '+plan.missed.length+' 个因素水平</summary><p>'+esc(plan.missed.join('、'))+'</p></details>':'')+
 '<div class="scroll">'+table(['顺序','组合','独立重复',...plan.names.map(esc)],plan.runs.slice(0,30).map((r,i)=>[i+1,...r.map(esc)]))+'</div>'+
 note('预览最多 30 行。请复核可行性、对照与批次安排，完整顺序见 CSV。'+(p.selection?'':'首轮按空间覆盖选点。导入结果后，进入「实验优化」查看高斯过程推荐。')):'')+
 detailPreview(p,preview)+'<h2>记录模板 · '+head.length+' 列</h2><div class="scroll">'+table(head.map(esc),sample.map(r=>r.map(esc)))+'</div><p>轮次、来源分组和真实测量值由实验人员填写。可按实际情况增删样本行。</p>'+
 row(preview?button('修改回答','stage=2;go(0)')+button('创建项目并生成模板','createProject()',true):button('下载记录模板 CSV','downloadTemplate()',true)+link('导入结果',3)+button('复制并修改问卷','draft={...profile};stage=2;go(0)')+(plan&&rows.length?link('高斯过程选点',5):'')+(plan?button('转为分组分析项目','followPlan()'):'')))
}
function followPlan(){
 let a=layout(profile)
 draft={...profile,mode:'stats',name:project+' · 分析',group:'组合编号',features:['独立重复序号',...a.plan.names].join(','),count:String(a.count)}
 stage=2;go(0)
}
function createProject(){newBook(draft)}
function downloadTemplate(){saveFile('DigitalLab-'+profile.mode+'.csv',csv(templateRows(activeDesign())))}
const iconPaths=['M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z','M2 6V4h8l2 3h10v13H2z M2 10h20','M8 3h8 M10 3v7L4 20q0 1 2 1h12q2 0 2-1l-6-10V3 M8 14h8','M3 4h18v16H3z M3 9h18 M3 14h18 M9 9v11','M3 20V4 M3 20h18 M6 15l5-6 4 3 6-8','M3 7h6m4 0h8M3 17h11m4 0h3M9 4h4v6H9zM14 14h4v6h-4z','M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2','M5 3h10l4 4v14H5z M9 11h6M9 15h6M15 3v5h4','M3 20h18 M6 16V9 M12 16V4 M18 16v-5']
function labIcon(i){return '<svg aria-hidden="true" class="taskIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+iconPaths[i]+'"/></svg>'}
let studyNote=''
function startFromNote(quick){
 const raw=$('researchNote').value.trim()
 if(quick&&!raw){$('researchNote').focus();toast('请写下研究问题，或先选择一个示例。');return}
 studyNote=raw
 openAssistant()
 $('studyText').value=raw
 if(quick)draftFromText()
 else $('studyEngine').focus()
}
function fillNote(i){
 const field=$('researchNote')
 if(field.value.trim()&&!examples.some(e=>e[1]===field.value)&&!confirm('用示例替换当前描述？'))return
 studyNote=field.value=examples[i][1]
 field.focus()
}
function landing(){
 if(stage>0)return questionnaire()
 const wells='<svg viewBox="0 0 240 110" aria-hidden="true" class="plate">'+Array.from({length:96},(_,j)=>{
 const c=j%12,r=Math.floor(j/12),level=(c*7+r*3+r*c)%11
 return '<circle cx="'+(10+c*20)+'" cy="'+(6+r*14)+'" r="4.7" stroke="#9fe6df" stroke-opacity=".48" fill="#71e4c8" fill-opacity="'+(level>7?.86:level>4?.35:.06)+'"/>'
 }).join('')+'</svg>'
 const recent=books.slice(0,3).map((b,i)=>'<button class="recent" onclick="enter(books['+i+'],undefined,0)"><strong>'+esc(b.profile.name)+'</strong><span>'+esc(modes[b.profile.mode])+' · '+b.rounds.length+' 轮　→</span></button>').join('')
 const tasks=['stats','train','plan'].map((k,i)=>'<button onclick="start(\''+k+'\')">'+labIcon([8,4,2][i])+'<b aria-hidden="true">↗</b><strong>'+modes[k]+'</strong><span>'+['比较处理组，查看分布和缺失值。','按批次验证分类或回归模型。','输入范围，首轮分散选点，回填后逐轮优化。'][i]+'</span></button>').join('')
 return '<div class="home"><div class="topline"><h1>研究工作台</h1><button class="plain" onclick="go(1)">'+(recent?'全部项目（'+books.length+'）':'打开项目或恢复备份')+' →</button></div>'+
 (recent?'<section class="resume"><h2>继续实验</h2>'+recent+'</section>':'')+
 '<div class="launch"><section class="composer"><h2><label for="researchNote">一句话建项目</label></h2><p>写下研究问题，先生成问卷草稿，核对后再创建。</p>'+
 '<textarea id="researchNote" rows="3" maxlength="1200" oninput="studyNote=this.value" placeholder="例如，比较 6 位供体在第 12 天和第 16 天的 EpCAM 阳性率。">'+esc(studyNote)+'</textarea>'+
 '<div class="presets"><span>填入示例</span>'+examples.map(([name],i)=>button(name,'fillNote('+i+')')).join('')+'</div>'+
 '<div class="runline"><button class="plain" onclick="startFromNote(false)">切换解析方式</button>'+button('生成问卷草稿 →','startFromNote(true)',true)+'</div></section>'+
 '<section class="upload" ondragover="event.preventDefault();this.classList.add(\'over\')" ondragleave="this.classList.remove(\'over\')" ondrop="event.preventDefault();this.classList.remove(\'over\');const f=event.dataTransfer.files[0];if(f){directStart();readSheet(f,true)}">'+wells+'<h2>已有实验数据？</h2><p>拖入表格，或从本机选择文件</p><button onclick="$(\'homeFile\').click()">直接导入 Excel</button><input id="homeFile" type="file" hidden accept=".csv,.tsv,.xlsx" onchange="const f=this.files[0];if(f){directStart();readSheet(f,true)}"><span>XLSX、CSV、TSV · 最大 8 MB</span></section></div>'+
 '<div class="libraryLine"><h2>手动建项目</h2><button class="plain" onclick="openAssistant()">项目助手 →</button></div><div class="tasks">'+tasks+'</div>'+
 '<div class="samples">'+button('只填范围，推荐首轮','quickSpace()')+'<strong>用模拟数据练习</strong><button class="plain" onclick="startPractice()">活率预测跟练</button><button class="plain" onclick="example()">微球制备示例</button><button class="plain" onclick="gpPractice()">高斯过程选点示例</button></div><p class="privacy">默认离线解析。项目保存在当前浏览器，换设备或网址前请备份。云端助手仅在你确认后发送描述或列名。</p></div>'
}
function profileChoice(){stage=-1;go(0)}
function example(){
 if(rows.length&&!confirm('切换至示例会替换未保存的数据，继续吗？'))return
 pack();book=null;statusText('演示数据');stage=0;profile=null;cls=false;demo();go(0)
}
function roleDefaults(){
 if(!profile)return
 let p=profile
 if(h.includes(p.unit+'编号'))roles=roles.map(r=>r==='id'?'-':r)
 if(h.includes(p.batch))roles=roles.map(r=>r==='g'?'-':r)
 roles=h.map((v,i)=>{
  if(v===p.unit+'编号')return 'id'
  if(v===p.batch)return p.mode==='train'?'g':'-'
  if(p.mode!=='train'){
   if(v===(p.mode==='plan'?'组合编号':p.group))return 'group'
   return splitFields(p.outputs).includes(v)?'measure':roles[i]
  }
  if(v===p.outputs){if(cls)units[i]='类别';return 'y'}
  if(splitFields(p.features).includes(v))return 'x'
  return roles[i]
 })
}
function guidedView(i){
 if(i===1)return hub()
 if(i===0&&(stage||!profile&&!rows.length))return landing()
 if(i===6)return null
 if(i===3&&book)return (rows.length&&!pending?'<details class="replaceSheet"><summary>更换本轮表格</summary>'+dropZone(false)+'</details>':dropZone(false))+(rows.length&&!pending?readingSummary()+(profile.mode==='train'?mapView():mappingView())+card('数据预览',table(h.map(esc),rows.slice(0,8).map(r=>r.map(esc)))):'')+attachments()
 if(i===3&&!profile&&!rows.length)return dropZone(true)
 if(!profile&&!rows.length)return card('从研究目的开始',link('填写项目问卷 →',0,true)+link('已有项目',1))
 if(!profile)return i===2?card('示例项目',button('为我的研究定制模板','profileChoice()',true)):null
 if(i===5&&profile.mode==='plan')return gpPage()
 if(i===2)return review(activeDesign())+row(link('查看实验时间线',0)+button('复制为空白项目','cloneProject(book)'))
 if(i===0)return card(esc(project),'<small>'+modes[profile.mode]+'　 /　'+kinds[profile.kind]+'</small><p>'+esc(profile.question)+'</p>'+row(link('查看模板',2)+link('导入表格',3,true)+(rows.length?(profile.mode==='train'&&!confirmed&&!result?'':link('分析 '+rows.length+' 条记录',4)):'')+button('新建项目','profileChoice()')))+timeline()+
 (rows.length?card('数据预览 · '+esc(source),table(h.map(esc),rows.slice(0,5).map(r=>r.map(esc)))):note(tips(profile)))
 if(i===5&&profile.mode==='stats')return card('当前任务为描述性分析',link('查看汇总',4)+button('规划新实验','start(\'plan\')',true))
 if(profile.mode!=='train'&&(i===4||i===7))return rows.length?statsPage():card('尚未录入测量值',link('下载模板',2)+link('导入数据',3,true))
 return null
}
