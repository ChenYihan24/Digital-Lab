let profile=null,draft=null,stage=0
const actionText={train:'建立分类或回归模型，按独立来源验证预测表现。',stats:'比较不同处理组的数值指标，查看分布与缺失情况。',plan:'还没有数据？从可行水平中选出第一轮测试条件。'}
const kindText={image:'图像特征表与独立标签',flow:'门控后导出的样本统计值',material:'配方、设备与性能指标',other:'自定义字段与结果'}
function chooseCards(opts,info,fn){
 return '<div class="choices">'+Object.keys(opts).map((key,i)=>'<button onclick="'+fn+'(\''+key+'\')"><small>0'+(i+1)+'　↗</small><strong>'+opts[key]+'</strong><span>'+info[key]+'</span></button>').join('')+'</div>'
}
function start(mode){draft={mode};stage=1;go(0)}
function selectKind(kind){draft=initial(draft.mode,kind);stage=2;go(0)}
function changeDraft(k,v){draft[k]=v}
function field(k,title,placeholder='',type='text'){
 let attr=' id="d_'+k+'" oninput="changeDraft(\''+k+'\',this.value)" placeholder="'+esc(placeholder)+'"'
 return '<label>'+title+(type==='area'?'<textarea rows="3"'+attr+'>'+esc(draft[k])+'</textarea>':'<input type="'+type+'"'+attr+' value="'+esc(draft[k])+'">')+'</label>'
}
function tips(p){
 return {image:'本版接收提取好的图像特征表。每行对应独立样本，同一样本的视野先汇总。干性标签应来自独立测定，不能由待验证特征反推。请按供体或批次决定验证分组。',flow:'使用 FlowJo 等软件导出的样本级统计表。建议记录母群、门控版本和有效事件数。药物与剂量共同决定组别时，请填写组合组名。原始 FCS 文件仅记录索引。',material:'每行代表一次独立制备。重复测量先汇总，保留原始文件索引。',other:'先定义一行代表什么，分清独立实验与重复测量。'}[p.kind]
}
function questionnaire(){
 if(stage===1)return card('02　主要数据来自哪里？','<p>'+modes[draft.mode]+'　 /　下一步可以自由修改预填字段。</p>'+chooseCards(kinds,kindText,'selectKind')+button('返回选择目的','stage=0;draft=null;go(0)'))
 if(stage===3)return review(draft,true)
 let p=draft,isPlan=p.mode==='plan',train=p.mode==='train'
 return card('03　'+modes[p.mode]+'　 /　'+kinds[p.kind],'<p>下方为可修改的示例。字段列表用逗号分隔，单位写在括号里。</p><div class="form">'+
 field('name','项目名称','给本次研究起一个名字')+field('question','希望解决什么问题？','描述研究问题')+
 field('unit','一行代表什么独立实验单位？','如独立培养样本')+field('batch','同源样本按哪一列分组？','如供体编号或批次')+
 field('rounds','计划轮次（选填，可后续增加）','待定','number')+
 (isPlan?field('budget','本轮需要多少种不同组合？','不含重复','number')+field('times','每种组合的独立重复数','','number')+field('reference','必须包含的对照组合（选填）','按因素顺序，例如 A,低')+field('levels','可行因素与水平 · 每行一个因素','材料: A,B,C','area')+field('exclude','不可行组合（选填，每行一个完整组合）','按因素顺序，例如 B,高','area'):
 field('count','总样本行数（留空只生成表头）','根据实际样本数填写','number')+
 (train?'<label>结果的类型<select id="targetType" onchange="draft.target=this.value"><option value="reg">数值 · 回归</option><option value="cls" '+(p.target==='cls'?'selected':'')+'>类别 · 分类</option></select></label>':field('group','需要比较哪一列的不同组别？','如药物组'))+
 field('features',train?'预测前可获得的数值特征':'附加条件（选填）','用逗号分隔'))+
 field('outputs',train?'一个独立测量的目标':'要记录的数值指标，可多列','输入名称和单位')+
 field('context','溯源字段（选填，默认不作输入）','如样品来源,文件名')+'</div>'+note(tips(p))+
 row(button('上一步','stage=1;go(0)')+button('预览项目与模板 →','previewProject()',true)+button('取消','stage=0;draft=null;go(0)')))
}
function previewProject(){
 try{
  for(let k of Object.keys(draft))draft[k]=draft[k].trim()
  if(!draft.name||!draft.question)throw Error('请填写项目名称和研究问题')
  layout(draft);stage=3;go(0)
 }catch(e){toast(e.message)}
}
function review(p,preview=false){
 const {head,plan,count}=layout(p),sample=templateRows(p).slice(1,6)
 const details=metrics([['研究目的',modes[p.mode]],['数据来源',kinds[p.kind]],['计划轮次',esc(p.rounds||'待定')],['模板行数',count||'仅表头']])
 return card((preview?'04　确认项目 · ':'')+esc(p.name),'<p>'+esc(p.question)+'</p><div class="compact">'+details+'</div>'+note(tips(p))+
 (plan?'<h2>首轮候选条件</h2><p>排除后可选 '+plan.available+' 组，选取 '+plan.picked.length+' 组，每组 '+esc(p.times)+' 次独立重复。按归一化数值距离与类别差异分散选点，再打乱执行顺序。</p>'+
 (plan.missed.length?note('本轮未覆盖的水平　'+esc(plan.missed.join('、')),true):'')+
 table(['顺序','组合','独立重复',...plan.names.map(esc)],plan.runs.slice(0,30).map((r,i)=>[i+1,...r.map(esc)]))+
 note('预览最多 30 行。请人工复核相容性、对照与批次安排，完整顺序见 CSV。首轮方案只追求覆盖，未使用预测模型。'):'')+
 '<h2>记录模板 · '+head.length+' 列</h2><div class="scroll">'+table(head.map(esc),sample.map(r=>r.map(esc)))+'</div><p>轮次、来源分组和真实测量值由实验人员填写。可按实际情况增删样本行。</p>'+
 row(preview?button('修改回答','stage=2;go(0)')+button('创建项目并生成模板','createProject()',true):button('下载记录模板 CSV','downloadTemplate()',true)+link('导入结果',3)+button('复制并修改问卷','draft={...profile};stage=2;go(0)')+(plan?button('转为分组分析项目','followPlan()'):'')))
}
function followPlan(){
 let a=layout(profile)
 draft={...profile,mode:'stats',name:project+' · 分析',group:'组合编号',features:['独立重复序号',...a.plan.names].join(','),count:String(a.count)}
 stage=2;go(0)
}
function createProject(){
 if(rows.length&&!confirm('请先保存需要保留的数据。创建新项目将切换当前工作区，继续吗？'))return
 profile={...draft};draft=null;stage=0;project=profile.name;cls=profile.target==='cls'
 rows=[];h=[];roles=[];units=[];source='';confirmed=false;limit='';invalidate()
 go(2);snapshot(true)
}
function downloadTemplate(){saveFile('DigitalLab-'+profile.mode+'.csv',csv(templateRows(profile)))}
function landing(){
 if(stage>0)return questionnaire()
 let banner='<div class="hero"><small>DIGITAL LAB　 /　项目向导</small><h1>这次实验，你想解决什么问题？</h1><p>选一个主要目标，回答几个问题，获得专属的记录表或首轮实验安排。</p>'+row(link('打开已保存项目',1)+button('体验微球示例','example()'))+'<svg viewBox="0 0 300 200">'+Array.from({length:24},(_,j)=>'<ellipse cx="'+(100+j*5)+'" cy="100" rx="58" ry="85" fill="none" stroke="#64d3bb" stroke-opacity=".47" transform="rotate('+(j*5-45)+' '+(100+j*5)+' 100)"/>').join('')+'</svg></div>'
 return banner+'<h2>01　选择研究目的</h2>'+chooseCards(modes,actionText,'start')+note('数据只在当前浏览器内处理。图像和流式项目使用已提取的特征或门控统计表。')
}
function hub(){
 return card('研究项目',row(button('新建项目','stage=0;draft=null;profileChoice()',true)+(profile||rows.length?button('保存当前快照','snapshot()'):'')+button('体验微球示例','example()'))+
 note('创建时保存问卷和模板。导入或修改数据后请手动保存快照。浏览器存储未加密，清理缓存可能导致丢失。')+
 table(['项目','任务','记录数','日期','操作'],list().map((o,j)=>[esc(o.project),esc(modes[o.profile?.mode]||'预测'),o.rows.length,esc(o.date),button('打开','restore('+j+')')+button('删除','removeSnap('+j+')')])))
}
function profileChoice(){stage=-1;go(0)}
function example(){
 if(rows.length&&!confirm('切换至示例会替换未保存的数据，继续吗？'))return
 stage=0;profile=null;cls=false;demo();go(0)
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
function statsMap(){
 return card('02　选择组别与测量指标',table(['字段','示例值','用途'],h.map((v,i)=>[esc(v),esc(rows[0][i]),'<select onchange="edit('+i+',this.value)">'+['-','id','group','measure'].map((k,j)=>'<option value="'+k+'" '+(roles[i]===k?'selected':'')+'>'+['忽略','独立编号','组别','数值指标'][j]+'</option>').join('')+'</select>']))+link('按组统计 →',4,true))
}
function statsRows(){
 const summary=summarize(rows,col('id'),col('group'),roles.flatMap((r,i)=>r==='measure'?[i]:[]))
 return [['组别','指标','有效 n','缺失','均值','样本 SD','中位数'],...summary.map(([g,j,...a])=>[g,h[j],...a.map(fmt)])]
}
function statsPage(){
 try{
  let [head,...data]=statsRows()
  return card(esc(project)+' · 描述性统计','<p>'+esc(profile.question)+'</p>'+table(head,data.map(r=>r.map(esc)))+note('每个指标单独排除空值。样本数小于 2 时不计算样本标准差。此页不推断显著性或因果关系。')+
  row(button('下载汇总 CSV','saveFile(\'summary.csv\',csv(statsRows()))',true)+link('修改映射',3)+button('打印报告','window.print()')))
 }catch(e){return card('检查数据',note(esc(e.message),true)+link('修改映射',3))}
}
function guidedView(i){
 if(i===1)return hub()
 if(i===0&&(stage||!profile&&!rows.length))return landing()
 if(i===6)return null
 if(!profile&&!rows.length)return card('从研究目的开始',link('填写项目问卷 →',0,true)+link('已有项目',1))
 if(!profile)return i===2?card('示例项目',button('为我的研究定制模板','profileChoice()',true)):null
 if(i===2||i===5&&profile.mode==='plan')return review(profile)
 if(i===0)return card(esc(project),'<small>'+modes[profile.mode]+'　 /　'+kinds[profile.kind]+'</small><p>'+esc(profile.question)+'</p>'+row(link('查看模板',2)+link('导入表格',3,true)+(rows.length?link('分析 '+rows.length+' 条记录',4):'')+button('新建项目','profileChoice()')))+
 (rows.length?card('数据预览 · '+esc(source),table(h.map(esc),rows.slice(0,5).map(r=>r.map(esc)))):note(tips(profile)))
 if(i===5&&profile.mode==='stats')return card('当前任务为描述性分析',link('查看汇总',4)+button('规划新实验','start(\'plan\')',true))
 if(profile.mode!=='train'&&(i===4||i===7))return rows.length?statsPage():card('尚未录入测量值',link('下载模板',2)+link('导入数据',3,true))
 return null
}
