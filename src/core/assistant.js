// Suggested project settings are ephemeral until the ordinary project wizard is confirmed.
const examples=[
 ['活率预测','我想用培养基中的葡萄糖浓度预测细胞活率，有5批实验，每批6个浓度，每个浓度两个重复。'],
 ['配对统计','比较6位供体在 D12 和 D16 的 EpCAM 阳性率 (%)，每位供体都测两个时间点。'],
 ['首轮组合','首轮设计，材料：A、B、C；工艺：P1、P2。选择3种组合，每组2次独立重复，记录评分 (1)。'],
 ['多图统计','比较4个处理条件的荧光强度 (a.u.)，每个条件3个独立重复，每个样本拍5张图像。']
]
const helpText={
 name:'方便日后在本机检索，建议写明对象和指标，不要填真实姓名。',
 question:'一句话说明要比较什么、预测什么或安排哪些组合。这也是历史检索的线索。',
 unit:'每行用一个编号标识。多个视野或复测孔通常不能直接当成多个独立样本。',
 batch:'同一批次或来源的记录一起进入验证集，避免同源记录同时用于训练和验证。',
 rounds:'表示计划开展几轮实验。批次不等于轮次，不确定可以留空。',
 count:'样本表的行数。配对数据的同一个体在每个时间点各占一行。',
 blocks:'同一组条件完整执行的批次数。只有一批可留空。',
 conditions:'每批测试多少种不同条件。同一条件的重复不增加条件数。',
 perCondition:'每个条件下分别制备了多少个独立样本。多个视野不增加这个数。',
 readings:'每个样本预计采集多少张图、多少个视野或多少次读数。',
 target:'预测连续数值选回归，预测标签选分类。这个选择决定模型及评价指标。',
 group:'用于比较不同条件。单队列配对可填写“队列”，导入时给所有样本填同一个组名。',
 features:'预测时应已知，避免把测量结果或据此计算的数值放进输入。统计任务可留空。',
 outputs:'填写测量指标和单位。回归只选一个目标。百分比请确认按 0–1 还是 0–100 记录。',
 context:'可用文件名等字段追溯原始记录，默认不作为模型输入。没有可留空。',
 subject:'同一个体不同时间点共用相同的个体编号，平台据此配对。',
 axis:'指定区分各次测量的列，例如时间点。分析时还可以调整参照顺序。',
 budget:'留空时按因素数推荐首轮组合数，不含重复。不得超过排除后可选的组合数。',
 times:'每种组合需要几次独立实验。总记录数为组合数乘以独立重复数。',
 levels:'每行填写一个因素及范围或水平，例如 0..10@2 表示步长 2。平台只在可行网格内选点。',
 reference:'需要保留的对照，按因素顺序填写完整组合。没有可留空。',
 exclude:'列出不可行的完整组合，每行一个，按因素顺序填写。没有可留空。'
}
function fieldHelp(k){
 return helpText[k]?'<span class="explain" data-help="'+k+'">'+esc(helpText[k])+'</span>':''
}
function fieldGuide(){
 return '<button type="button" class="why" aria-pressed="false" onclick="toggleExplanations(this)">解释每个选项</button><div id="whyPanel"></div>'
}
function toggleExplanations(el){
 const card=el.closest('.card'),active=card.classList.toggle('showWhy')
 el.setAttribute('aria-pressed',String(active));el.textContent=active?'收起填写说明':'解释每个选项'
 if(!active){releaseEngine();$('whyPanel').innerHTML='';return}
 const options=Array.from(card.querySelectorAll('[data-help]'),span=>'<option value="'+span.dataset.help+'">'+esc(span.parentNode.firstChild.textContent)+'</option>')
 $('whyPanel').innerHTML='<details class="columnAssist"><summary>请 AI 再举一个例子</summary><p>仅使用问卷题目、任务类型和固定说明，填写的答案不会传给模型。</p><label>想了解哪一项？<select id="whyKey" onchange="clearExplanation()">'+options.join('')+'</select></label>'+enginePanel('why')+engineButtons('why','解释这一项','explainField()')+'<p role="status" id="whyResult"></p></details>'
}
function clearExplanation(){stopModel();$('whyStatus').textContent='';$('whyResult').textContent=''}
async function explainField(){
 const key=$('whyKey'),k=key.value,result=$('whyResult'),status=$('whyStatus')
 const input=JSON.stringify({task:modes[draft.mode],title:key.selectedOptions[0].textContent,guide:helpText[k]})
 result.textContent=''
 try{
  const v=await askModel('why','help',input)
  if(key!==$('whyKey')||key.value!==k)return
  if(v&&(typeof v.explanation!=='string'||!v.explanation.trim()||v.explanation.length>500))throw Error('模型未能解释此项，请参考下方说明。')
  status.textContent=v?'AI 举例，仅作填写参考。':'已显示本机说明。如需 AI 举例，请选择模型。'
  result.textContent=v?v.explanation:helpText[k]
 }catch(e){if(key.value===k)status.textContent=e.message}
}
const numWords='零一二三四五六七八九'
function parseNumber(v){
 if(!v)return 0
 if(/^\d+$/.test(v))return Number(v)
 const s=v.replace(/两/g,'二'),[a,b]=s.split('十')
 if(b!==undefined)return (a?numWords.indexOf(a):1)*10+(b?numWords.indexOf(b):0)
 return Math.max(0,numWords.indexOf(s))
}
function numberIn(text,pattern){
 const m=text.match(new RegExp(pattern.replace('#','([0-9]+|[零一二两三四五六七八九十]+)')+'','i'))
 return parseNumber(m?.[1])
}
const predictorWords=/浓度|含糖量|糖含量|剂量|电压|流速|温度|压力|湿度|时长|速度|转速|黏度|粘度|纯度|面积|圆度|concentration|dose|voltage|temperature|flow.?rate|duration|speed/i
const outcomeWords=/活率|存活率|活力|阳性率|凋亡率|转化率|成球率|直径|产量|评分|强度|效率|模量|viability|survival|yield|score|diameter|response|outcome|target|label|^结果|^标签|MFI/i
const idPattern=/^(?:独立)?(?:培养|处理)?(?:样本|样品|实验|制备|记录|检测|run|sample)?[ _-]?(?:id|编号|号)$/i
const groupPattern=/^(实验批次|批次|批次编号|批号|供体|供体编号|batch([ _-]?id)?|donor([ _-]?id)?)$/i
function columnRole(name){
 const key=name.trim().replace(/[（(][^()（）]*[）)]\s*$/,'').trim()
 if(idPattern.test(key)||/^(?:sample|制备编号)$/i.test(key))return 'id'
 if(groupPattern.test(key))return 'g'
 if(/编号|批次|日期|序号|轮次|复测|重复|时间点|备注|文件|预测|拟合|估计|predicted|calculated|^index$/i.test(key))return '-'
 if(outcomeWords.test(key))return 'y'
 if(predictorWords.test(key))return 'x'
 return '-'
}
function suggestTraining(head,records=[]){
 const guesses=head.map((v,i)=>{
  const k=columnRole(v)
  if(k==='x'&&records.length&&records.some(r=>r[i]!==''&&!Number.isFinite(+r[i])))return '-'
  return k
 })
 return guesses.map(k=>k==='x'||guesses.filter(t=>t===k).length===1?k:'-')
}
function getUnits(name){return name.match(/[（(]([^()（）]+)[）)]\s*$/)?.[1]?.trim()||''}
function addUnit(name,unit){return name&&unit&&!getUnits(name)?name+' ('+unit+')':name}
function captureTerms(t,re){
 const names=[]
 for(const m of t.matchAll(re)){
  let k=m[0].trim(),tail=t.slice(m.index+m[0].length)
  let u=tail.match(/^\s*(?:[（(]\s*([^,，;；()（）\n]{1,16})\s*[）)]|(%|％|mg\/mL|g\/L|mg\/L|mmol\/L|mM|μM|μm|kPa|kV|°C|℃)(?![a-z]))/i)
  k=addUnit(k,(u?.[1]||u?.[2]||'').replace('％','%'))
  if(!names.includes(k))names.push(k)
 }
 // Ignore generic repetitions of a more specific term.
 return names.filter(k=>getUnits(k)||!names.some(other=>other!==k&&other.replace(/\s*[（(][^）)]+[）)]$/,'').endsWith(k)))
}
function parseStudy(raw){
 const t=raw.normalize('NFKC').trim()
 const mode=/首轮|排布|排列组合|生成组合|因素水平|设计组合|正交设计/.test(t)?'plan':/预测|建模|回归|分类模型|训练模型|建模|predict|regression/i.test(t)?'train':/比较|对比|统计|差异|配对|汇总|绘图|变化|compare/i.test(t)?'stats':''
 const kind=/流式|FACS|阳性率|MFI/i.test(t)?'flow':/图像|视野|显微|形态特征/.test(t)?'image':/材料|电喷|工艺|制备/.test(t)?'material':'other'
 const features=captureTerms(t,/(?:葡萄糖|蔗糖|药物|材料|试剂|血清|糖|[a-z0-9-]+)?浓度|含糖量|糖含量|药物剂量|剂量|电压|流速|温度|压力|湿度|培养时长|处理时间|转速|黏度|粘度|细胞面积|圆度|glucose concentration|temperature|voltage|dose/gi)
 const outputs=captureTerms(t,/(?:细胞)?(?:存活率|活率|活力|凋亡率)|(?:[a-z0-9+-]+\s*)?阳性率|(?:微球|颗粒|平均)?直径|产量|(?:干性)?评分|荧光强度|成球状态|成球率|弹性模量|转化率|MFI|(?:cell )?viability|survival|yield|diameter/gi)
 const field=(re)=>t.match(re)?.[1]?.trim()||''
 const explicitX=field(/(?:输入变量|特征|自变量|输入\s*X?)\s*(?:为|是|:)\s*([^;。！？\n]+)/i)
 const explicitY=field(/(?:结果指标|输出|目标变量|因变量|目标\s*Y?|测量指标)\s*(?:为|是|:)\s*([^;。！？\n]+)/i)
 const batches=numberIn(t,'#\\s*(?:个)?(?:独立)?批(?:次|实验)?')
 const levels=numberIn(t,'#\\s*(?:个|种|档|组)?(?:不同)?(?:葡萄糖)?(?:浓度|剂量|水平)')
 const conditions=numberIn(t,'#\\s*(?:个|种|组)?(?:不同)?(?:实验|处理|培养)?条件')||levels
 const independent=numberIn(t,'#\\s*(?:个|次|份|组|孔)?\\s*(?:独立(?:生物学)?|生物学|生物)(?:重复|样本)')
 const readings=numberIn(t,'#\\s*(?:个|次|份|张|幅|孔)?\\s*(?:技术重复|复测|视野|图像|图片|照片|读数|数据点|图(?![像片]))')
 const repeatTokens=t.match(/(?:[0-9]+|[零一二两三四五六七八九十]+)\s*(?:个|次|份|组|孔)?\s*(?:(?:独立|技术|生物学|生物|平行)\s*)?(?:重复|复测)/g)||[]
 const mixed=repeatTokens.length>1||/技术重复|复测/.test(t)&&/独立重复|生物学重复/.test(t)
 const repeats=mixed?0:numberIn(repeatTokens[0]||'','#')
 const count=numberIn(t,'(?:一共|总计|合计|共|已有|总样本量为?)\\s*#\\s*(?:行|条|个样本|份样本)')
 const donors=numberIn(t,'#\\s*(?:位|个|名)?供体')
 const times=[...new Set((t.match(/(?:D(?:ay)?\s*\d+|第\s*\d+\s*天)/gi)||[]).map(s=>s.toLowerCase().replace(/\s/g,'')))]
 const paired=mode==='stats'&&(/配对|纵向|同一(?:个体|供体|患者)|重复测量/.test(t)||!!donors&&times.length>1)&&!/不配对|非配对|不同供体|独立两组/.test(t)
 const groups=field(/按([^,。;：:\s]{1,12})分组/)
 const p={...initial(mode||'stats','other'),mode,kind,name:'',question:raw.trim(),unit:paired?'样本':'独立样本',
  features:explicitX||features.join(','),outputs:explicitY||outputs.join(','),batch:mode==='train'&&!batches&&/供体/.test(t)?'供体编号':'批次',
  target:/分类|成功与否|是否|类别|阳性或阴性/.test(t)?'cls':'reg',count:count?String(count):'',
  structure:paired?'paired':'single',subject:paired?(/供体/.test(t)?'供体编号':'个体编号'):'',axis:paired?(/时间|D\d|天|周/i.test(t)?'时间点':'配对条件'):'',
  group:groups||(paired?'队列':features[0]||(conditions||/处理组|对照组|实验组/.test(t)?'处理组':''))}
 if(kind==='image'&&readings)p.context='图像文件名'
 if(mode==='stats'&&p.group)p.features=splitFields(p.features).filter(v=>v!==p.group).join(',')
 const type=mixed?'':independent?'independent':/技术重复|复测|重复测量同一/.test(t)?'technical':''
 p.times=type==='independent'&&repeats?String(repeats):''
 if(mode==='plan'){
  p.design='maximin'
  p.features='';p.levels=t.split(/[;。\n]/).map(x=>x.match(/(?:^|,)\s*([^,:]{1,16}):\s*([^:]+)$/)).filter(m=>m&&/[,、]/.test(m[2])).map(m=>m[1].trim()+': '+m[2].replace(/、/g,',')).join('\n')
  p.budget=String(numberIn(t,'#\\s*(?:种|个|组)?(?:不同)?组合')||'')
 }
 return {p,batches,levels,repeats,count,donors,times,type,paired,mixed,conditions,independent,readings}
}
function applyRepeatHints(a){
 const p=a.p
 if(a.countEdited)return
 const n=a.mixed?(a.readings?a.independent:0):a.repeats?(a.type==='independent'?a.repeats:0):a.independent
 if(!a.readingsEdited)p.readings=String((a.type==='technical'&&a.repeats?a.repeats:a.readings)||'')
 if(p.mode==='plan'){p.times=String(n||'');return}
 p.count=suggestedCount(a,a.type)
 const balanced=!a.paired&&a.conditions&&n&&(!a.count||a.count===(a.batches||1)*a.conditions*n)
 p.conditions=balanced?String(a.conditions):''
 p.blocks=balanced&&a.batches?String(a.batches):''
 p.perCondition=balanced?String(n):''
 if(balanced)p.count=String((a.batches||1)*a.conditions*n)
}
function suggestedCount(a,type){
 if(a.p.mode==='plan'||a.mixed)return ''
 if(a.repeats&&!type)return ''
 if(type==='technical'&&a.repeats)return ''
 if(a.count)return String(a.count)
 if(a.paired&&a.donors&&a.times.length>1)return String(a.donors*a.times.length)
 if(a.batches&&a.levels&&a.repeats&&type==='independent')return String(a.batches*a.levels*a.repeats)
 return ''
}
function titleFor(p){
 const base=(p.outputs||'').replace(/[（(][^）)]*[）)]/g,'').trim()
 const x=(p.features||p.group||'').split(',')[0].replace(/[（(][^）)]*[）)]/g,'').trim()
 return (p.mode==='train'?[x,base].filter(Boolean).join('与')+(base?'预测':''):p.mode==='plan'?(base||'实验')+'首轮设计':base+(p.structure==='paired'?'配对分析':base?'分组分析':'')).slice(0,64)
}
