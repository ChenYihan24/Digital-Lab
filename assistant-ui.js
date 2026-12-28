let assistantDraft=null,assistantSource='',lastAssistant=null
function openAssistant(){
 pending=null;stage=6;draft=null;assistantDraft=null;lastAssistant=null;assistantSource=''
 go(0)
}
function assistantPanel(){
 return '<section class="card askLab"><div class="eyeline">项目助手　 /　 第 1 步</div><h1>这次想研究什么？</h1><p>写下实验目的、分组、指标和重复数。先生成可编辑的问卷，确认后才建项目。</p>'+
 '<label for="studyText">实验描述</label><textarea rows="4" id="studyText" maxlength="1200" placeholder="例如，比较同一批供体在两个时间点的阳性率。">'+esc(assistantSource)+'</textarea>'+
 '<div class="row exampleList"><span>试用示例</span>'+examples.map(([title],i)=>button(title,"useExample("+i+")")).join('')+'</div>'+
 enginePanel('study')+engineButtons('study','生成问卷草稿 →','draftFromText()')+
 '<div class="row altActions">'+button('手动选择研究目的','profileChoice()')+button('已有表格，直接导入','directStart()')+button('返回工作台','stage=0;go(0)')+'</div></section>'
}
function useExample(i){$('studyText').value=examples[i][1];$('studyText').focus()}
function mergeSuggestions(a,v,raw){
 const p=a.p
 if(!v)return
 const compact=s=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'')
 if(!p.mode&&['train','stats','plan'].includes(v.mode))p.mode=v.mode
 if(!['features','outputs','group','batch','subject','axis','mode'].some(k=>typeof v[k]==='string'&&v[k].trim()))throw Error('未识别到可用字段。请补充实验目的或切换到快速识别。')
 for(const k of ['features','outputs','group','batch','subject','axis']){
  if(typeof v[k]!=='string'||!v[k].trim()||v[k].length>160||/[<>={}]/.test(v[k]))continue
  let fields=splitFields(v[k])
  // Ignore invented values, units and columns. Counts and repeats are never taken from the model.
  if(!fields.length||fields.some(s=>!compact(raw).includes(compact(s))||/^[+@-]/.test(s)))continue
  if(k==='features'||k==='outputs'){
   const known=splitFields(p[k])
   if(known.some(s=>getUnits(s)||!fields.some(v=>compact(v).includes(compact(s)))))continue
   if(k==='outputs'&&p.mode==='train'&&fields.length!==1)continue
   if(fields.some(v=>splitFields(p[k==='outputs'?'features':'outputs']).includes(v)))continue
   p[k]=fields.join(',')
  }else if(fields.length===1&&(k==='batch'||p.mode==='stats')){
   const label=fields[0]
   // Counts such as “5批” do not identify columns.
   if(/^(?:每|同一|共|第|[零一二两三四五六七八九十\d])/.test(label))continue
   if(k==='batch'&&!/(?:批次|批号|编号|供体|来源|batch|donor|id)$/i.test(label))continue
   if(k!=='batch'&&p[k])continue
   if(k==='subject'&&!/供体|个体|编号|受试|donor|subject|id/i.test(label))continue
   if(k==='axis'&&!/时间|时点|条件|time|day/i.test(label))continue
   if(![...splitFields(p.features),...splitFields(p.outputs),p.unit+'编号','实验轮次'].includes(label))p[k]=label
  }
 }
 if(p.mode==='stats'&&p.subject&&p.axis){p.structure='paired';a.paired=true}
 if(p.mode==='stats'&&!p.group)p.group=p.features.split(',')[0]||''
 if(p.mode==='stats')p.features=splitFields(p.features).filter(x=>x!==p.group).join(',')
 if(p.mode==='train')p.features=splitFields(p.features).filter(x=>x!==p.outputs).join(',')
}
async function draftFromText(){
 const box=$('studyText'),status=$('studyStatus'),raw=box.value.trim()
 if(!raw){status.textContent='先写一句实验描述，或选择上方示例。';return}
 box.readOnly=true
 try{
  const a=parseStudy(raw),v=await askModel('study','project',raw)
  if(box!==$('studyText')||box.value.trim()!==raw)return
  mergeSuggestions(a,v,raw)
  assistantSource=raw
  a.engine=$('studyEngine').selectedOptions[0].textContent
  if($('studyEngine').value==='ollama')a.engine+=' · '+$('studyModel').value
  lastAssistant=a
  if(!a.p.mode){
   status.innerHTML='这次主要想做什么？'+row(Object.entries(modes).map(([k,n])=>button(n,"chooseGoal('"+k+"')")).join(''))
   return
  }
  chooseGoal(a.p.mode)
 }catch(e){status.textContent=e.message}finally{box.readOnly=false}
}
function chooseGoal(mode){
 if(!lastAssistant||$('studyText').value.trim()!==assistantSource){
  $('studyStatus').textContent='描述已改变，请重新生成。';return
 }
 const a=lastAssistant,p=a.p
 p.mode=mode
 if(mode==='stats'&&!p.group){p.group=p.features.split(',')[0]||'';p.features=splitFields(p.features).slice(1).join(',')}
 if(mode==='train'&&!p.features&&p.group)p.features=p.group
 p.name=titleFor(p);applyRepeatHints(a)
 draft=p;assistantDraft=a;stage=2;go(0)
}
function backToDescription(){stage=6;draft=null;assistantDraft=null;lastAssistant=null;go(0)}
function assistReview(){
 const a=assistantDraft,p=draft
 if(!a||a.p!==p)return ''
 const prompts=[]
 if(a.repeats){
  prompts.push('<label>每组的 '+a.repeats+' 个重复属于哪一种？<select id="repeatAnswer" onchange="repeatAnswer(this.value)"><option value="">请选择，暂不推算行数</option><option value="independent" '+(a.type==='independent'?'selected':'')+'>独立样本，分别记录</option><option value="technical" '+(a.type==='technical'?'selected':'')+'>同一样本的图像或复测</option></select></label>')
 }
 for(const k of p.mode==='train'?['features','outputs']:['outputs']){
  if(!p[k]||splitFields(p[k]).length!==1||getUnits(p[k])||p.target==='cls'&&k==='outputs')continue
  prompts.push('<label>'+esc(p[k])+' 的单位是什么？<input maxlength="24" placeholder="如 g/L、%、1" onchange="unitAnswer(\''+k+'\',this.value)"></label>')
 }
 const missing=[]
 if(!p.outputs)missing.push('测量指标')
 if(p.mode==='train'&&!p.features)missing.push('预测前已知的输入')
 if(p.mode==='stats'&&!p.group)missing.push('分组列')
 if(p.mode==='plan'&&!p.levels)missing.push('因素及可行水平')
 if(!p.name)missing.push('项目名称')
 return '<section class="card assistantReview"><div class="eyeline">项目助手　 /　 第 2 步</div><h2>先核对这份草稿</h2><p>'+esc(a.engine)+'　·　仅填入问卷，尚未创建项目。</p>'+
 (prompts.length?'<div class="form">'+prompts.join('')+'</div>':'')+
 (missing.length?note('还需填写：'+missing.join('、')+'。请在下方补充。',true):'')+
 '<div id="countTip" role="status">'+countHint(a)+'</div>'+row(button('修改描述','backToDescription()')+button('改选研究目的','profileChoice()'))+'</section>'
}
function countHint(a){
 if(a.countEdited||a.readingsEdited)return note('已采用下方「重复与采集」中的手动设置。')
 if(a.p.conditions||a.p.readings&&a.p.mode!=='plan'&&a.p.count)return note(esc(repeatMessage(a.p))+'。可在下方「重复与采集」调整。')
 if(a.mixed)return note('请在「重复与采集」分别核对独立样本数和每个样本的图像或读数。')
 if(a.p.mode==='plan'&&a.type==='technical')return note('技术重复不计入独立重复数。请在下方另填每种组合的独立重复数。',true)
 if(a.p.mode==='plan')return note('请确认因素水平、独立重复数及排除项。未提供的条件请手动补充。')
 if(a.repeats&&a.type==='technical')return note('已填入每个样本的读数。请在「重复与采集」中另填独立样本数。',true)
 if(a.repeats&&!a.type)return note('重复类型未确认，暂不自动计算行数。可先生成只有表头的模板。')
 if(a.count)return note('描述中给出的记录数为 '+a.count+'，请复核。')
 if(a.paired&&a.donors&&a.times.length>1)return note(a.donors+' 位供体 × '+a.times.length+' 个时间点，预计 '+a.donors*a.times.length+' 行。单一队列请在组别列填写相同组名。')
 if(a.batches&&a.levels&&a.repeats)return note(a.batches+' 批 × '+a.levels+' 档 × '+a.repeats+' 个独立重复，预计 '+a.batches*a.levels*a.repeats+' 行。')
 return note('请检查下方的样本单位、分组和指标。行数未知时可以留空。')
}
function repeatAnswer(type){
 const a=assistantDraft
 a.type=type
 applyRepeatHints(a)
 for(const k of ['conditions','blocks','perCondition','readings','times','count']){
  if($('d_'+k))$('d_'+k).value=draft[k]||''
 }
 refreshRepeats()
 $('countTip').innerHTML=countHint(a)
}
function unitAnswer(k,u){
 u=u.trim()
 if(!u||/[,，()（）<>]/.test(u)){toast('请直接在下方问卷核对字段和单位');return}
 const input=$('d_'+k)
 if(!input.value.trim()||splitFields(input.value).length!==1)return
 input.value=draft[k]=addUnit(input.value.trim().replace(/\s*[（(][^）)]+[）)]$/,''),u)
}
function columnPanel(){
 return '<details class="columnAssist"><summary>查看字段建议或用 AI 核对列名</summary><p>按当前任务推测列的用途，确认表头后还可以修改。模型只接收任务类型和所选表头，请先确认这一行不含样本数据。</p>'+
 enginePanel('column')+engineButtons('column','更新字段建议','reviewColumns()')+'<div id="columnProposal">'+columnTable()+'</div></details>'
}
function importedFields(){
 const [head,...data]=normalize(pending.data.slice(pending.at)),train=pending.goal==='train'
 const map=train?suggestTraining(head,data):infer(head,data)
 return {head,train,map}
}
const roleLabels={'-':'忽略',id:'记录编号',g:'验证分组',x:'输入 X',y:'目标 Y',group:'分组因素',subject:'个体编号',time:'配对条件 / 时间',measure:'测量指标'}
function columnTable(){
 try{
  const {head,train,map}=importedFields(),choices=pending.proposal||map
  const items=head.map((v,i)=>[esc(v),esc(getUnits(v)||'待核对'),roleLabels[choices[i]]])
  return '<div class="scroll proposal">'+table(['原始列名','表头单位','建议用途'],items)+'</div>'+
   (train&&(!choices.includes('y')||!choices.includes('x'))?note('无法唯一判断输入或目标，请在下一页手动指定。',true):'')+
   (pending.proposal?'<label><input id="useProposal" type="checkbox"> 确认采用此模型建议，未勾选则使用本机规则。</label>':'')
 }catch(e){return note(esc(e.message),true)}
}
function clearProposal(){
 stopModel()
 if(!pending)return
 delete pending.proposal
 if($('columnStatus'))$('columnStatus').textContent=''
 if($('columnProposal'))$('columnProposal').innerHTML=columnTable()
}
function checkedRoles(v,train,len){
 const list=v.roles,valid=train?['id','x','g','y','-']:['id','group','measure','time','subject','-']
 const single=train?['id','g','y']:['id','subject','time']
 if(!Array.isArray(list)||list.length!==len||list.some(x=>!valid.includes(x))||single.some(k=>list.filter(v=>v===k).length>1))throw Error('模型返回的列数或用途冲突，已保留规则建议。')
 return list
}
function checkedColumnProposal(v,{head,train,map}){
 const list=checkedRoles(v,train,head.length)
 const conflict=head.findIndex((name,i)=>{
  const role=list[i],known=map[i]
  if(known===role)return false
  if(/轮次|备注|文件名|filename|^round$/i.test(name))return role!=='-'
  if(train)return known!=='-'||columnRole(name)!=='-'||(/编号|序号|日期|预测|拟合|估计|重复|predicted|calculated/i.test(name)&&['x','y'].includes(role))
  return ['id','subject','time','group'].includes(known)
 })
 if(conflict>=0)throw Error('AI 对「'+head[conflict]+'」的判断与本机规则冲突，已保留原建议。请在下一页核对列用途。')
 return list
}
async function reviewColumns(){
 const a=pending,output=$('columnStatus'),at=a.at,goal=a.goal
 clearProposal()
 try{
  const fields=importedFields(),{head,train}=fields
  const v=await askModel('column','columns',JSON.stringify({task:train?'训练':'统计',columns:head}))
  if(a!==pending||a.at!==at||goal!==a.goal||output!==$('columnStatus'))return
  if(v)a.proposal=checkedColumnProposal(v,fields)
  $('columnProposal').innerHTML=columnTable()
  output.textContent=v?'请先检查建议，勾选后才会采用。':'已按列名和本机数据类型生成建议。'
 }catch(e){output.textContent=e.message}
}
