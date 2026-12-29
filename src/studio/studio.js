const xDef=(name='')=>({name,type:'连续',lo:0,hi:10,step:'',unit:'',list:''})
const yDef=(name='')=>({name,source:'数值',unit:'',dir:'max',goal:'',weight:100})
const titleV=v=>v.name+(v.unit?' ('+v.unit+')':'')
function designProfile(p){
 return {...initial('plan','other'),levels:p.x.map(f=>f.name+'：'+(f.type==='类别'?f.list:f.lo+'..'+f.hi+(f.step||f.type==='整数'?'@'+(f.step||1):''))).join('\n'),design:'maximin',exclude:p.exclude||'',reference:p.control||'',times:String(p.repeat),outputs:p.y.map(t=>t.name).join(',')}
}
function checkDef(p,required=false){
 if(!p.name.trim())fail('请填写项目名称')
 if(required&&(!p.x.length||!p.y.length))fail('请先定义输入因素和输出指标')
 const keys=[...p.x,...p.y].map(t=>t.name.trim())
 if(keys.some(x=>!x||/[,，:：\n]/.test(x)||/^(样本编号|实验轮次|组合编号|独立重复序号|批次|备注|失败原因|图像或读数序号)$/.test(x))||unique(keys).length!==keys.length)fail('名称不能为空、重复或使用系统列名、逗号和冒号')
 if(p.y.length>12)fail('最多支持 12 个输出指标')
 for(const f of p.x)if(f.type!=='类别'){
  if(!finite(f.lo)||!finite(f.hi)||+f.lo>=+f.hi||f.step!==''&&!(+f.step>0))fail('请核对 '+f.name+' 的上下限和步长')
  if(f.type==='整数'&&![f.lo,f.hi,f.step||1].every(v=>Number.isInteger(+v)))fail('整数因素只能使用整数边界和步长')
 }
 for(const f of p.y)if(!finite(f.weight)||+f.weight<0||f.dir==='near'&&!finite(f.goal))fail('请核对指标权重和目标值')
 if(p.x.length)searchSpace(designProfile(p))
 integer(p.repeat,50,'独立重复');integer(p.reads,5000,'每个样本的读数')
}
function wizard(){P=R=null;draftV=blank();stepV=0;goV('wizard')}
function bindV(obj,key,t='',kind='text',refresh=false){
 const a=`${obj}.${key}=this.value.trim()${refresh?';renderFields()':''}`
 const v=obj==='draftV'?draftV[key]:draftV[obj[7]][+obj.match(/\d+/)[0]][key]
 return Array.isArray(kind)?sel('',kind,v,a,'aria-label="'+esc(t||key)+'"'):input('',v,t,kind,`aria-label="${esc(t||key)}" oninput="${esc(a)}"`)
}
function basics(){return label('项目名称 *',bindV('draftV','name','例如，材料性能优化'))+label('研究目的',bindV('draftV','purpose','希望回答什么问题？'))+label('项目描述',`<textarea rows="3" oninput="draftV.description=this.value">${esc(draftV.description)}</textarea>`)}
function designInputs(){
 const p=draftV
 const make=(kind,f,i)=>{
  const x=kind==='x',a=(k,l,t='text',refresh=false)=>bindV(`draftV.${kind}[${i}]`,k,l,t,refresh)
  const remove=btn('移除',`draftV.${kind}.splice(${i},1);renderFields()`,'text')
  return x?[a('name','因素名'),a('type','变量类型',['连续','整数','类别'],true),...(f.type==='类别'?[a('list','甲,乙,丙'),'—','—']:[a('lo','最小值','number'),a('hi','最大值','number'),a('step','自动','number')]),a('unit','可选'),remove]:
  [a('name','指标名'),a('source','数据来源',['数值','图像','FCS']),a('unit','可选'),a('dir','优化方向',[['max','越高越好'],['min','越低越好'],['near','接近目标值']],true),f.dir==='near'?a('goal','目标值','number'):'—',a('weight','相对权重','number'),remove]
 }
 return '<h3>输入因素 X</h3><p>连续范围会离散为候选网格，默认每轴最多 11 个值。类别用逗号分隔。</p>'+
 (p.x.length?table(['因素','类型','下限 / 类别列表','上限','步长','单位',''],p.x.map((f,i)=>make('x',f,i)),'fields'):'')+btn('添加因素','draftV.x.push(xDef());renderFields()','','plus')+
 '<h3>输出指标 Y</h3><p>第一个指标作为概览主指标。多目标推荐会将相对权重归一化。</p>'+
 (p.y.length?table(['指标','来源','单位','优化方向','目标值','权重',''],p.y.map((f,i)=>make('y',f,i)),'fields'):'')+btn('添加指标','draftV.y.push(yDef());renderFields()','','plus')+
 more('高级设置 · 对照和约束',label('首轮必选对照',bindV('draftV','control','按因素顺序，例如 5,10'))+label('不可行的完整组合，每行一组',`<textarea oninput="draftV.exclude=this.value">${esc(p.exclude)}</textarea>`))
}
function renderFields(){$('fields').innerHTML=designInputs()}
function collectionV(){
 return form(label('每个条件的独立重复数',bindV('draftV','repeat','独立重复','number'))+label('每个样本的读数或文件数',bindV('draftV','reads','默认 1','number')))+
 '<h3>记录类型</h3>'+row(['数值','图像','FCS','其他附件'].map(t=>`<label><input type="checkbox" ${draftV.types.includes(t)?'checked':''} onchange="draftV.types=this.checked?[...draftV.types,'${t}']:draftV.types.filter(x=>x!=='${t}')">${t}</label>`).join(''))+
 note('计划数量用于生成模板。每个样本可关联多个文件和读数，按实际数量计算，同一样本的复测不会增加独立样本数。')
}
function wizardView(){
 const steps=['基本信息','实验设计','数据采集','确认项目'],p=draftV
 const page=[()=>basics()+more('一句话填写问卷 · 可选',`<textarea id="intent" placeholder="例如，输入：温度、时间；输出：强度。每组 3 个独立重复。" rows="3"></textarea>`+enginePanel('study')+engineButtons('study','解析并核对','guard(fillIntent)')),
 ()=>'<div id="fields">'+designInputs()+'</div>',collectionV,
 ()=>`<h3>${esc(p.name)}</h3><p>${esc(p.purpose)}</p>`+table(['项目设置','内容'],[['输入因素',esc(p.x.map(titleV).join('、')||'稍后填写')],['输出指标',esc(p.y.map(titleV).join('、')||'稍后填写')],['采集',esc(p.types.join('、'))+' · 每组 '+esc(p.repeat)+' 个独立样本，每个样本 '+esc(p.reads)+' 条记录']])+note('先生成方案可预览并修改选点。导入历史数据时可直接按轮次拆分。')][stepV]()
 return line('新建项目',btn('取消','home()'))+`<ol class="steps">${steps.map((t,i)=>`<li class="${i===stepV?'active':''}">${i+1}　${t}</li>`).join('')}</ol>`+
 box(steps[stepV],page+'<hr>'+row((stepV?btn('上一步',"stepV--;goV('wizard')"):'')+(stepV<3?btn('下一步','guard(wizardNext)','pri','arrow'):btn('生成首轮方案',"guard(()=>finishWizard('next'))",'pri')+btn('导入已有数据',"guard(()=>finishWizard('records'))")+btn('仅创建项目',"guard(()=>finishWizard('overview'))"))))
}
async function fillIntent(){
 const raw=val('intent');if(!raw)fail('请先填写研究描述')
 const a=parseStudy(raw),v=await askModel('study','project',raw)
 if(!$('intent'))return
 const p=draftV
 p.name||=titleFor(a.p)||raw.slice(0,24);p.purpose||=raw
 const pick=k=>splitFields(typeof v?.[k]==='string'?v[k]:a.p[k]||'').flatMap(s=>s.split('、')).filter(t=>!v||raw.includes(t))
 p.x=pick('features').map(t=>({...xDef(t),lo:'',hi:''}));p.y=pick('outputs').map(t=>yDef(t))
 p.repeat=a.independent||a.repeats||1;p.reads=a.readings||1
 goV('wizard');toast('已预填，请检查名称并在下一步核对因素范围。')
}
function wizardNext(){if(stepV===0){if(!draftV.name.trim())fail('请填写项目名称')}else checkDef(draftV);stepV++;goV('wizard')}
function finishWizard(to){checkDef(draftV,to==='next');register(draftV,to);if(to==='records')sheetStart()}
function designView(){
 draftV=clone({...P,history:[],rounds:[],legacy:null,models:[]})
 return line('实验设计',btn('保存设计','guard(commitDesign)','pri'),P.name)+box('因素与指标','<div id="fields">'+designInputs()+'</div>')+box('重复与文件',collectionV())+box('项目信息',basics())+row(btn('保存设计','guard(commitDesign)','pri'))
}
function commitDesign(){
 checkDef(draftV)
 const data=allRows()
 if(data.length||P.models.length)for(const k of ['x','y']){
  if(!P[k].every((f,i)=>draftV[k][i]?.name===f.name&&draftV[k][i].unit===f.unit))fail('项目已有记录。为避免错列，已有字段的名称、单位与顺序需保留，可以追加字段。')
 }
 snapshot('修改实验设计')
 for(const k of ['name','purpose','description','x','y','repeat','reads','types','control','exclude'])P[k]=clone(draftV[k])
 for(const a of data)for(const k of ['x','y'])while(a[k].length<P[k].length)a[k].push('')
 changed();goV('overview');toast('已保存项目设计')
}
