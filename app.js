const $=id=>document.getElementById(id),esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const names=['工作台','研究项目','实验设计','数据中心','智能分析','实验优化','知识库','分析报告']
const button=(v,a,p=false)=>'<button class="'+(p?'pri':'')+'" onclick="'+a+'">'+v+'</button>',link=(v,i,p)=>button(v,'go('+i+')',p)
const card=(title,body)=>'<div class="card"><h2>'+title+'</h2>'+body+'</div>', note=(s,w=false)=>'<div class="note '+(w?'warn':'')+'">'+s+'</div>',table=(h,rs)=>'<table>'+[h,...rs].map((r,i)=>'<tr>'+r.map(x=>i?'<td>'+x+'</td>':'<th>'+x+'</th>').join('')+'</tr>').join('')+'</table>'
const metrics=p=>'<div class="metrics">'+p.map(([a,b])=>card('','<small>'+a+'</small><strong>'+b+'</strong>')).join('')+'</div>', row=s=>'<div class="row">'+s+'</div>',grid=(a,b)=>'<div class="grid">'+a+b+'</div>'
let timer
function toast(m){$('msg').textContent=m;clearTimeout(timer);timer=setTimeout(()=>$('msg').textContent='',5000)}
function saveFile(name,data){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+data],{type:'text/plain;charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
const csv=rows=>rows.map(r=>r.map(v=>'"'+(typeof v==='string'&&/^[=+@\-\t\r]/.test(v)&&!Number.isFinite(+v)?"'":"")+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')
const fmt=v=>Number.isFinite(v)?Number(v.toFixed(3)):'—'
let page=0,project='电喷雾微球优化',source='',h=[],rows=[],roles=[],units=[],cls=false,result=null,confirmed=false,limit='',design='浓度 (% w/v),电压 (kV),流速 (mL/h)',objective='平均直径 (μm)',approved=false
const xs=()=>roles.flatMap((r,i)=>r==='x'?[i]:[]),col=r=>roles.indexOf(r)
function invalidate(){result=null;approved=false}
function loadData(a,s,demo=false){
 let data=normalize(a);[h,...rows]=data;source=s;invalidate();confirmed=false;limit=''
 roles=h.map((v,j)=>/^(batch|批次|实验批次)$/i.test(v)?'g':/^(id|run id|制备编号|实验编号)$/i.test(v)?'id':'-')
 units=h.map(v=>v.match(/[（(](.+?)[）)]/)?.[1]||'')
 if(demo){roles=['id','g','x','x','x',cls?'-':'y',cls?'y':'-'];units[6]='类别';limit=cls?'0.75':'15'}
 else {let idx=h.indexOf(objective);if(idx>=0)roles[idx]='y';for(let j=0;j<h.length;j++)if(design.split(/[,，]/).map(t=>t.trim()).includes(h[j])&&roles[j]==='-')roles[j]='x'}
}
function demo(){
 let a=[['制备编号','批次','浓度 (% w/v)','电压 (kV)','流速 (mL/h)','平均直径 (μm)','成球状态']]
 for(let i=0;i<40;i++){let c=1+i%5*.25,u=7+(i*7%9)*.5,q=1+(i*3%7)*.2;a.push(['R'+(101+i),'B'+(1+Math.floor(i/10)),c,u,fmt(q),fmt(125+65*c-10*u+34*q+5*Math.sin(i)),c>=1.5?'成功':'失败'])}
 project='电喷雾微球优化';loadData(a,'模拟数据 · 40 次制备',true)
}
async function upload(file){
 if(!file)return
 try{if(file.size>8000000)throw Error('文件超过 8 MB');let a=/\.xlsx$/i.test(file.name)?await excel(await file.arrayBuffer()):csvParse(await file.text());loadData(a,file.name);go(3);toast('已读取文件，请确认各列用途')}catch(e){toast(e.message)}
}
function check(){
 const issues=[],x=xs(),y=col('y'),g=col('g'),id=col('id')
 if(!x.length||x.length>15)issues.push('请选择 1–15 个数值输入')
 if(y<0)issues.push('请选择一个目标')
 if(id<0)issues.push('请选择唯一的独立实验编号')
 if(rows.length<8)issues.push('本版训练至少需 8 行，达到此数仍需评估可靠性')
 if(!confirmed)issues.push('请确认每行对应独立实验，且输入在预测前已知')
 if([...x,y].some(j=>j>=0&&!units[j].trim()))issues.push('请填写输入和目标单位，无量纲请填 1，类别填“类别”')
 const data=rows.map((r,i)=>({id:r[id],x:x.map(j=>+r[j]),g:r[g<0?id:g],y:cls?r[y]:+r[y],line:i+2}))
 const bad=rows.flatMap((r,i)=>roles.some((role,j)=>role!=='-'&&(!r[j]||((role==='x'||role==='y'&&!cls)&&!Number.isFinite(+r[j]))))?[i+2]:[])
 if(bad.length)issues.push('空值或非数值共 '+bad.length+' 行，含表头行号 '+bad.slice(0,8).join('、'))
 const groups=new Set(data.map(r=>r.g)).size,nid=new Set(data.map(r=>r.id)).size,levels=new Set(data.map(r=>r.y)).size
 if(id>=0&&nid<rows.length)issues.push('制备编号重复，请按独立实验汇总后导入')
 if(groups<2)issues.push('无法留组验证，需补充独立组或批次')
 if(levels<2||cls&&levels>20)issues.push('目标无变化或分类超过 20 类，请检查任务')
 if(x.some(j=>new Set(rows.map(r=>+r[j])).size<2))issues.push('请移除没有变化的输入')
 if(y>=0&&x.some(j=>rows.every(r=>r[j]===r[y]||+r[j]===+r[y])))issues.push('输入与目标相同，存在数据泄漏')
 return {issues,data,groups,nid,levels}
}
function edit(i,v){if(['id','g','y'].includes(v))roles=roles.map(r=>r===v?'-':r);roles[i]=v;confirmed=false;invalidate();go(3)}
function mapView(){
 return card('02　确认字段与单位',table(['列名','示例','用途','单位或类型'],h.map((v,i)=>[esc(v),esc(rows[0][i]),'<select onchange="edit('+i+',this.value)">'+['-','id','g','x','y'].map((k,j)=>'<option value="'+k+'" '+(roles[i]===k?'selected':'')+'>'+['忽略','独立实验编号','验证分组','输入 X','目标 Y'][j]+'</option>').join('')+'</select>','<input aria-label="单位" value="'+esc(units[i])+'" onchange="units['+i+']=this.value;invalidate();confirmed=false;go(3)">']))+task()+confirmBox()+link('检查数据质量 →',4,true))
}
function confirmBox(){return '<label><input type="checkbox" '+(confirmed?'checked':'')+' onchange="confirmed=this.checked;invalidate();go(page)"> 每行对应一次独立实验，输入在预测前已知，已核对单位和分组</label>'}
function task(){return '<label>任务类型　<select onchange="changeTask(this.value)"><option value="0">回归 · 预测数值</option><option value="1" '+(cls?'selected':'')+'>分类 · 预测类别</option></select></label>'}
function changeTask(v){cls=v==='1';if(['成球状态','平均直径 (μm)'].includes(objective))objective=cls?'成球状态':'平均直径 (μm)';confirmed=false;limit='';invalidate();if(source.startsWith('模拟数据 ·')&&h.length===7){roles[5]=cls?'-':'y';roles[6]=cls?'y':'-';limit=cls?'0.75':'15'}go(page)}
function list(){try{return JSON.parse(localStorage.getItem('dlv1')||'[]')}catch{return []}}
function snapshot(){
 try{if(!rows.length)throw Error('请先选择数据');let a=list();a.unshift({project,source,h,rows,roles,units,cls,limit,date:new Date().toLocaleString()});localStorage.setItem('dlv1',JSON.stringify(a));go(1);toast('数据快照已保存到此浏览器')}catch(e){toast('无法保存，请检查浏览器存储空间或权限')}
}
function restore(i){let a=list()[i];if(a){({project,source,h,rows,roles,units,cls,limit}=a);confirmed=false;invalidate();go(3)}}
function newProject(){let n=$('new').value.trim();if(!n)return toast('请输入项目名称');if(rows.length&&!confirm('切换将清空当前未保存的工作区，继续吗？'))return;project=n;h=[];rows=[];source='';roles=[];units=[];confirmed=false;limit='';invalidate();go(2)}
function diagram(){
 let data=result?result.results.map(r=>[r.y,r.p]):rows.map(r=>[+r[xs()[0]],+r[col('y')]])
 if(cls||!data.length||!xs().length||col('y')<0||data.some(r=>!r.every(Number.isFinite)))return note('在数据中心确认数值字段后可查看回归散点图。')
 let xx=data.map(r=>r[0]),yy=data.map(r=>r[1]),a=Math.min(...xx),b=Math.max(...xx),c=Math.min(...yy),d=Math.max(...yy)
 if(result){a=c=Math.min(a,c);b=d=Math.max(b,d)}
 let X=x=>62+456*(x-a)/(b-a||1),Y=y=>227-194*(y-c)/(d-c||1)
 return '<svg class="chart" viewBox="0 0 560 275" fill="#60778b" font-size="13">'+Array.from({length:5},(_,i)=>'<path stroke="#e0e8ec" d="M62 '+(227-i*48.5)+'h456"/><text x="54" text-anchor="end" y="'+(231-i*48.5)+'">'+fmt(c+(d-c)*i/4)+'</text><text x="'+(62+i*114)+'" y="250" text-anchor="middle">'+fmt(a+(b-a)*i/4)+'</text>').join('')+(result?'<path d="M62 227L518 33" stroke="#779794" stroke-dasharray="6 4"/>':'')+data.map(([x,y],i)=>'<circle cx="'+X(x)+'" cy="'+Y(y)+'" r="4.7" fill="'+['#088577','#4572bf','#d09243','#825db3','#318998'][(result?result.results[i].fold-1:Math.floor(i/10))%5]+'" opacity=".8"><title>'+fmt(x)+' / '+fmt(y)+'</title></circle>').join('')+'</svg><center>'+ (result?'横轴 实测值　·　纵轴 折外预测值　·　虚线为理想预测':'横轴 '+esc(h[xs()[0]])+'　·　纵轴 '+esc(h[col('y')]))+'</center>'
}
function metric(){return cls?'平衡准确率':'平均绝对误差 · '+esc(units[col('y')])}
function passed(){return result&&limit!==''&&(cls?result.value>result.baseline&&result.value>=+limit:result.value<result.baseline&&result.value<=+limit)}
function train(){
 let q=check();if(q.issues.length)return toast(q.issues[0])
 limit=$('limit').value.trim()
 if(!limit||!Number.isFinite(+limit)||+limit<0||cls&&+limit>1)return toast('请设置合理的验证标准')
 $('run').disabled=true;$('run').innerText='训练中…'
 const input=JSON.stringify([q.data,cls,limit,source])
 setTimeout(()=>{try{if(page!==4||!confirmed||input!==JSON.stringify([check().data,cls,limit,source]))return;result=validate(q.data,cls);approved=false;go(4);$('performance').scrollIntoView()}catch(e){go(4);toast(e.message)}},40)
}
function performance(){
 if(!result)return ''
 const r=result
 let a=cls?table(['实际类别','样本数','识别正确','召回率'],[...new Set(r.results.map(a=>a.y))].map(c=>{let b=r.results.filter(x=>x.y===c),n=b.filter(x=>x.p===c).length;return [esc(c),b.length,n,fmt(n/b.length)]})):diagram()
 return '<div id="performance">'+card('折外验证　/　'+metric(),metrics([['随机森林',fmt(r.value)],['简单基准',fmt(r.baseline)],['预设标准',(cls?'≥ ':'≤ ')+esc(limit)],['验证折数',r.folds.length]])+note(passed()?'优于基准并达到设定标准，可试算新条件。仍需独立实验验证。':'未同时满足两项条件。仅保留探索性结果，暂停新条件预测。',!passed())+a+table(['折次','训练行','验证行','森林','基准'],r.folds.map(a=>a.map(fmt)))+row((passed()?link('试算新条件',5,true):'')+link('分析报告',7)+button('下载折外预测 CSV','exportResults()')))+'</div>'
}
function exportResults(){saveFile('validation.csv',csv([['编号','分组','折次','实测','预测','基准'],...result.results.map(r=>[r.id,r.g,r.fold,r.y,r.p,r.base])]))}
function bounds(i){let a=rows.map(r=>+r[i]);return [Math.min(...a),Math.max(...a)]}
function predict(){
 let x=xs().map(i=>$('x'+i).value)
 if(x.some(s=>s===''||!Number.isFinite(+s)))return toast('请填写所有数值')
 if(xs().some((j,i)=>+x[i]<bounds(j)[0]||+x[i]>bounds(j)[1])){$('out').innerHTML=note('超出训练数据的单变量范围，暂停预测。',true);return}
 let value=result.predict(x.map(Number));$('out').innerHTML=note('试算结果　'+esc(h[col('y')])+'　<b>'+esc(cls?value:fmt(value))+'</b>')+button('审核后下载候选条件','candidate()',true)
}
function candidate(){if(!$('out').querySelector('b'))return;saveFile('candidate.csv',csv([xs().map(j=>h[j]).concat('预测值 · 待验证'),xs().map(j=>$('x'+j).value).concat($('out').querySelector('b').innerText)]))}
function template(){
 if(!objective.trim()||!design.trim())return toast('请填写变量与目标')
 let a=['制备编号','批次',...design.split(/[,，]/).map(v=>v.trim()),objective.trim()]
 if(a.includes('')||new Set(a).size<a.length)return toast('字段需要唯一且完整')
 saveFile('design.csv',csv([a,...Array.from({length:8},(_,i)=>['R0'+(i+1),...a.slice(1).map(()=>'')])]))
}
function view(i){
 let q=check(),dataInfo=metrics([['测量记录',rows.length],['独立编号',col('id')<0?'—':q.nid],['验证分组',col('g')<0?'—':q.groups],['输入变量',xs().length]])
 let status=note(q.issues.length?q.issues.map(esc).join('<br>'):'字段检查通过。请结合模型验证和实验背景判断结果。',!!q.issues.length)
 let empty=card('开始分析前，请先准备数据',link('打开数据中心',3,true))
 if(i===0)return '<div class="hero"><small>DIGITAL LAB　 /　研究工作台</small><h1>'+esc(project)+'</h1><p>'+esc(source||'新项目 · 暂无数据')+'</p>'+row(link('导入数据',3,true)+link('设计实验',2))+'<svg viewBox="0 0 300 200">'+Array.from({length:24},(_,j)=>'<ellipse cx="'+(100+j*5)+'" cy="100" rx="58" ry="85" fill="none" stroke="#64d3bb" stroke-opacity=".47" transform="rotate('+(j*5-45)+' '+(100+j*5)+' 100)"/>').join('')+'</svg></div>'+dataInfo+grid(card(result?'模型验证':'实验数据预览',rows.length?(cls?table(h.map(esc),rows.slice(0,5).map(r=>r.map(esc))):diagram()):'导入后查看'),card('下一步',!rows.length?link('导入文件',3):result?link('查看结果',7):status+link(q.issues.length?'核对字段':'开始分析',q.issues.length?3:4,true)))+note('本地工作区 · 刷新会丢失未保存记录。可在研究项目中保存数据快照。')
 if(i===1)return card('新建工作区',row('<input id="new" placeholder="项目名称">'+button('新建项目','newProject()',true)+button('载入模拟项目','if(confirm(\'将替换未保存的工作区，继续吗？\')){demo();go(0)}')))+card('本机数据快照',note('快照包含原表数据，存于此浏览器。请在可信设备上使用，不含训练模型。')+button('保存当前数据','snapshot()',true)+table(['项目','数据来源','保存时间','操作'],list().map((o,j)=>[esc(o.project),esc(o.source),esc(o.date),button('载入','restore('+j+')')+button('删除','removeSnap('+j+')')])))
 if(i===2)return grid(card('生成实验记录模板',task()+'<label>预测目标（含单位）<br><input style="width:100%" value="'+esc(objective)+'" onchange="objective=this.value"></label><label>预测前可获得的输入，用逗号分隔<br><input style="width:100%" value="'+esc(design)+'" onchange="design=this.value"></label>'+note('模板会附加制备编号与批次。默认生成 8 个编号，可增删，不代表所需样本量。')+row(button('下载 CSV 模板','template()',true)+link('已有数据',3))),card('实验前自查',['不同条件在各批次间均衡分配','每次独立制备都有唯一编号','技术重复保留原始明细，建模前汇总','预先定义成功标准或可接受误差'].map(t=>'<label><input type="checkbox"> '+t+'</label>').join('')))
 if(i===3)return card('01　读取本地文件','<div class="drop" ondragover="event.preventDefault()" ondrop="event.preventDefault();upload(event.dataTransfer.files[0])">拖放文件或选择表格　<input type="file" accept=".csv,.tsv,.xlsx" onchange="upload(this.files[0])"><p>首行为列名，支持 UTF-8 CSV、TSV 和普通 XLSX。文件不离开浏览器。</p></div><p>当前　'+esc(source||'等待导入')+'</p>')+(rows.length?mapView()+card('原始数据 · 前 8 行',table(h.map(esc),rows.slice(0,8).map(r=>r.map(esc)))):'')
 if(i===6)return card('科研方法速查',[['该记录多少组数据？','先区分独立实验、批次与技术重复。没有通用的样本量保证，多拍图片无法替代新的独立制备。'],['分类还是回归？','预测成功与否选分类，预测直径等数值选回归。没有标签的数据可先预览，当前版本不做聚类。'],['随机森林适用吗？','可探索数值因素之间的非线性关系。先和简单基准比较，观察不同批次间误差。预测贡献不能证明因果作用。'],['如何验证新批次？','将同一批次留在同一折。每个组只验证一次，无批次时按独立编号划分。分类各折的召回率只计该折出现的类别。'],['如何读报告？','回归的平均绝对误差越低越好，分类平衡准确率为各类别召回率均值，越高越好。总体指标基于合并的折外预测。']].map(([a,b])=>'<details open><summary>'+a+'</summary><p>'+b+'</p></details>').join(''))
 if(!rows.length)return empty
 if(i===4)return dataInfo+card('数据质控　/　'+esc(source),status+(col('g')<0?note('未设置批次，将按独立编号验证，无法评估跨批次表现。',true):'')+confirmBox()+link('修改字段',3))+(!q.issues.length?card('随机森林 · '+(cls?'分类':'回归'),'<p>目标　'+esc(h[col('y')])+'　 /　40 棵树，最多 5 折，按组划分。与训练折的'+(cls?'多数类别':'平均值')+'比较。</p><label>预先设置'+metric()+(cls?'下限（0–1）':'上限')+'　<input type="number" id="limit" step="any" value="'+esc(limit)+'" oninput="invalidate();document.getElementById(\'performance\')?.remove()"></label><button id="run" class="pri" onclick="train()">训练并验证</button>')+performance():'')
 if(i===5)return !passed()?card('新条件试算',note('请先完成训练，且验证表现达到预设标准并优于基准。',true)+link('智能分析',4)):card('输入候选条件',xs().map(j=>'<label>'+esc(h[j])+'　'+bounds(j).join(' – ')+'　<input id="x'+j+'" type="number" step="any" oninput="document.getElementById(\'out\').innerHTML=\'\'" value="'+esc(rows[0][j])+'"></label>').join('')+button('预测','predict()',true)+'<div id="out"></div>'+note('仅检查各变量范围。新组合仍可能远离已有样本，需人工审核。此处仅用于试算。'))
 return card(esc(project)+' · '+esc(source),dataInfo+'<p>输入　'+xs().map(j=>esc(h[j])).join('、')+'<br>目标　'+esc(h[col('y')])+'<br>分组　'+esc(h[col('g')]||'按编号')+'</p>'+status+button('打印或另存为 PDF','window.print()'))+(result?performance():note('暂无模型结果。')+link('进入智能分析',4))
}
function removeSnap(j){if(confirm('确认删除这条本地快照？')){let a=list();a.splice(j,1);localStorage.setItem('dlv1',JSON.stringify(a));go(1)}}
function go(i){
 page=i;$('menu').innerHTML=names.map((n,j)=>'<button class="'+(i===j?'on':'')+'" onclick="go('+j+')"><i>0'+(j+1)+'</i>'+n+'</button>').join('')
 $('project').textContent=project+'　⌄';$('crumb').textContent='Digital Lab　 /　'+names[i]
 $('content').innerHTML=(i?'<h1>'+names[i]+'</h1><p>'+esc(source)+'</p>':'')+view(i);window.scrollTo(0,0)
}
demo();go(0)

