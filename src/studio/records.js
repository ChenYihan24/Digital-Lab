function historyImport(){modal('导入历史项目',label('项目备份 · JSON','<input type="file" accept=".json" onchange="guard(()=>restoreV(this.files[0]))">')+note('备份会作为新项目导入，保留当前项目。只有实验表格时可按轮次导入。')+btn('导入历史表格','sheetStart(true)'))}
function sheetStart(quick=false){
 importing={quick,owner:P,round:R}
 modal(quick?'快速分析 · 新建数据项目':'导入数据 · 第 '+R.no+' 轮',
 label('表格文件 · CSV / TSV / XLSX，最多 8 MB','<input type="file" accept=".csv,.tsv,.xlsx" onchange="guard(()=>readV(this.files[0]))">')+
 label('或粘贴带表头的 Excel 区域','<textarea rows="6" id="pasteTable"></textarea>')+btn('预览粘贴内容',"guard(()=>mapSheet(csvParse(val('pasteTable'))))",'pri')+note('一张表可包含多轮数据。首行写列名，首列可使用样本编号，轮次列填正整数。'))
}
async function readV(f){
 if(!f)return
 const job=importing
 if(f.size>8e6)fail('表格超过 8 MB')
 job.name=f.name
 const data=/\.xlsx$/i.test(f.name)?await excel(await f.arrayBuffer()):csvParse((await f.text()).replace(/^\ufeff/,''))
 job.file=f
 if(job===importing&&$('modal').open)mapSheet(data)
}
function mapSheet(data){
 const j=importing
 ;[j.h,...j.rows]=normalize(data)
 const p=j.quick?null:P
 j.define=!p||!p.x.length&&!p.y.length
 const common=[['ignore','忽略'],['id','样本编号'],['round','实验轮次'],['c','组合编号'],['rep','独立重复序号'],['batch','批次'],['fail','失败原因'],['note','备注'],['seq','图像或读数序号']]
 const roles=common.concat(j.define?[['x','输入因素'],['y','输出指标']]:['x','y'].flatMap(k=>p[k].map((f,i)=>[k+i,titleV(f)])))
 const guess=j.h.map((v,i)=>{
  const found=roles.find(t=>t[1]===v);if(found)return found[0]
  if(/^(样本|实验|独立样本)?(编号|id)$|^sample[ _]?id$/i.test(v))return 'id'
  if(/^(轮次|round)$/i.test(v))return 'round'
  if(/^(批号|batch|供体编号)$/i.test(v))return 'batch'
  if(!j.define)return ['x','y'].map(k=>[k,p[k].findIndex(f=>f.name===v)]).filter(t=>t[1]>=0).map(([k,i])=>k+i)[0]||'ignore'
  return i===j.h.length-1?'y':'x'
 })
 modal('预览并核对列用途',note(j.rows.length+' 条记录 · '+j.h.length+' 列。轮次列可将数据分到不同轮次。')+
 (j.quick?label('项目名称',input('sheetName',j.name?.replace(/\.[^.]+$/,'')||'快速分析')):form(label('写入方式',sel('sheetMode',[['append','追加新样本'],['update','按编号回填已有样本'],['replace','替换目标轮次整张表']],R.rows.length?'update':'append'))+label('没有轮次列时写入',input('sheetNo',R.no,'','number'))))+
 table(['列名','示例 1','示例 2','用途'],j.h.map((v,i)=>[esc(v),esc(j.rows[0][i]),esc(j.rows[1]?.[i]),sel('mapping'+i,roles,guess[i])]))+
 label('同一样本多条读数的汇总方式',sel('readingAgg',['均值','中位数']))+row(btn('核对写入范围','guard(prepareSheet)','pri')+btn('重新选择','sheetStart('+j.quick+')')))
}
function inferred(name,values){
 const list=unique(values.filter(Boolean)),f=xDef(name)
 if(list.length>1&&list.every(finite)){
  const sorted=list.map(Number).sort((a,b)=>a-b)
  f.lo=sorted[0];f.hi=sorted.at(-1)
 }else{f.type='类别';f.list=list.join(',')}
 return f
}
function prepareSheet(){
 const j=importing,map=j.h.map((_,i)=>val('mapping'+i)),mode=val('sheetMode')||'append',base=val('sheetNo')||1
 const single=map.filter(m=>!['x','y','ignore'].includes(m))
 if(unique(single).length!==single.length)fail('同一字段不能映射到多列')
 const p=j.quick?blank():clone({...P,history:[]})
 if(j.quick){p.name=val('sheetName');if(!p.name)fail('请填写项目名称')}
 if(j.define){
  for(const k of ['x','y'])p[k]=map.flatMap((m,i)=>m===k?[k==='x'?inferred(j.h[i],j.rows.map(r=>r[i])):yDef(j.h[i])]:[])
  if(!p.y.length)fail('至少选择一列数值输出指标')
  for(const k of ['x','y']){let n=0;map.forEach((v,i)=>{if(v===k)map[i]=k+n++})}
 }
 if(mode==='update'&&!map.includes('id'))fail('按编号回填需要样本编号')
 const details=map.includes('seq'),sets=new Map()
 if(details&&!map.includes('id'))fail('多次读数需要样本编号')
 for(const [idx,r] of j.rows.entries()){
  const get=k=>r[map.indexOf(k)]||''
  const no=integer(get('round').replace(/^第\s*|\s*轮$/g,'')||base,9999,'实验轮次')
  if(!sets.has(no))sets.set(no,new Map())
  const id=get('id')||(!map.includes('id')?'R'+no+'-I'+(idx+1):'')
  if(!id)fail('第 '+(idx+2)+' 行缺少样本编号')
  const set=sets.get(no)
  const x=p.x.map((_,i)=>get('x'+i)),y=p.y.map((_,i)=>get('y'+i))
  if(y.some(v=>v&&!finite(v)))fail('第 '+(idx+2)+' 行包含非数值输出')
  if(!set.has(id))set.set(id,{id,c:get('c'),rep:get('rep'),batch:get('batch'),fail:get('fail'),note:get('note'),x,y,measures:[],seq:[]})
  const a=set.get(id),seq=details?integer(get('seq'),5000,'读数序号'):1
  if(a.seq.includes(seq))fail(id+' 重复，请核对样本编号和读数序号')
  if(JSON.stringify(a.x)!==JSON.stringify(x)||a.c!==get('c')||a.rep!==get('rep')||a.batch!==get('batch'))fail(id+' 的条件或来源不一致')
  a.seq.push(seq);if(details)a.measures.push(y)
 }
 const summary=[]
 for(const [no,set] of sets){
  let r=p.rounds.find(t=>t.no===no)
  if(!r){r=emptyRound(no);p.rounds.push(r)}
  const prev=r.rows.length
  if(mode==='replace'){r.rows=[];r.files.forEach(f=>f.id='')}
  const samples=new Map(r.rows.map(a=>[a.id,a])),groups=new Map()
  for(const a of r.rows){const k=JSON.stringify(a.x);groups.set(k,{c:a.c,n:(groups.get(k)?.n||0)+1})}
  for(const a of set.values()){
   delete a.seq
   if(details)a.y=mergeMeasures(a.measures,val('readingAgg')==='中位数',p)
   const old=samples.get(a.id)
   if(old&&mode!=='update')fail('第 '+no+' 轮已存在 '+a.id+'。请改用按编号回填或修改样本编号。')
   if(mode==='update'){
    if(!old)fail('第 '+no+' 轮未找到 '+a.id+'，请核对轮次或改用追加')
    for(const k of ['x','y'])a[k].forEach((v,i)=>{if(map.includes(k+i)&&v!=='')old[k][i]=v})
    for(const k of ['c','rep','batch','fail','note'])if(a[k])old[k]=a[k]
    if(details)old.measures=a.measures
   }else{
    const k=JSON.stringify(a.x),g=groups.get(k)||{c:'C'+(r.rows.length+1),n:0}
    g.n++;a.c||=g.c;a.rep||=g.n;groups.set(k,{c:a.c,n:g.n})
    integer(a.rep,5000,'重复序号');r.rows.push(a)
   }
  }
  r.reviewed=false
  summary.push([no,prev,set.size,r.rows.length])
 }
 if(p.rounds.length>1)p.rounds=p.rounds.filter(r=>r.rows.length||r.files.length||r.note||r.plan.length||!j.quick&&P.rounds.length>1)
 p.rounds.sort((a,b)=>a.no-b.no);p.active=Math.max(...sets.keys());p.proposal=null
 j.dest=p;j.sets=sets;j.mode=mode
 modal('确认写入 '+p.name,table(['轮次','原样本数','本次涉及','写入后'],summary)+note(({append:'追加新样本',update:'按编号更新非空字段，未提供的字段保留',replace:'替换列出的轮次全部样本，旧文件保留在所属轮次，原表可从版本快照恢复'})[mode],mode==='replace')+btn('确认导入','guard(applySheet)','pri'))
}
async function applySheet(){
 const j=importing,p=j.dest
 if(j.file){const data=await asUrl(j.file);p.rounds.find(r=>r.no===p.active).files.push({id:'',name:j.name,data,kind:'原始表格'})}
 if(j!==importing||P!==j.owner||R!==j.round||!$('modal').open)return
 if(j.quick){register(p,'stats');return}
 snapshot('导入表格 · '+j.rows.length+' 行')
 Object.assign(P,p,{rev:P.rev,history:P.history})
 openProject(projects.indexOf(P),'records',p.active);persistV()
}
