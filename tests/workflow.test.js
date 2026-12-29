const fs=require('node:fs'),vm=require('node:vm')
const html=fs.readFileSync(require('node:path').join(__dirname, '../classic.html'),'utf8'),code=html.split('<script>')[1].split('</script>')[0]
const suite=async function(){
 function ok(condition,label){if(!condition)throw Error(label)}
 const verify=()=>{
  const text=$('content').innerHTML
  for(const m of text.matchAll(/on(?:input|click|change|keydown|drop)="([^"]*)"/g)){
   new Function(m[1].replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&amp;','&'))
  }
 }
 const a=[['项目表'],['样本编号','药物','剂量','供体','时间','指标 (%)'],['1','A','1','s1','D1','10'],['2','A','1','s1','D2','20'],['3','A','1','s2','D1','30'],['4','A','2','s1','D1','60']]
 ok(guessHeader(a)===1,'header')
 const [head,...data]=normalize(a.slice(1)),map=infer(head,data)
 ok(map.join()==='id,group,group,subject,time,measure','mapping')
 const m=analyse(head,data,map)
 ok(m.diff[0][3]===1&&m.diff[0][4]===1&&m.diff[0][5]===10&&m.summary.length===4,'paired')
 ok(m.missing[0].ids.join()==='s2'&&m.missing[0].name.includes('D2'),'identify missing observation')
 ok(analyse(head,data,map,'D2,D1').diff[0][5]===-10,'reference')
 let rejected=false
 try{analyse(head,[...data,data[0]],map)}catch{rejected=true}
 ok(rejected,'duplicate')
 const big=initial('plan','flow')
 big.budget='101';big.levels='A: '+Array.from({length:101},(_,i)=>i).join(',')
 const [ph,...pr]=templateRows(big)
 ok(analyse(ph,pr,ph.map((_,i)=>i===0?'id':i===3?'group':i===ph.length-1?'measure':'-')).summary.length===101,'101 combinations')
 ok(nearest('药物分析',[{text:'细胞'},{text:'药物浓度'}])[0].text==='药物浓度','search')
 for(let mode of ['stats','train','plan']){
  start(mode);verify();selectKind('flow');verify();draft.name='QA'
  if(mode==='plan')draft.budget='3'
  if(mode==='stats'){draft.structure='paired';draft.subject='供体编号';draft.axis='时点'}
  previewProject();ok(stage===3,'review');verify()
  createProject();verify()
 }
 const repeats={...initial('stats','other'),name:'重复练习',question:'比较评分',outputs:'评分',conditions:'4',perCondition:'3',readings:'5'}
 newBook(repeats);verify();go(3)
 const detail=detailRows(repeats)
 detail.slice(1).forEach((r,j)=>{r[3]=r.at(-3);r[4]=String(j%5+1)})
 pending={data:detail,at:0,direct:false,name:'readings.csv',file:new Blob(['raw'])}
 go(3);verify();$('readingMethod').value='mean'
 await acceptSheet()
 ok(rows.length===12&&rows[0][4]==='3'&&current().readingInfo.raw===60,'60 readings, 12 units')
 ok(analyse(h,rows,roles,'').summary.every(r=>r[2]===3),'three units per group')
 saveMapping();ok(hasDetail(profile)&&detailRows(validProfile(profile)).length===61,'mapping retains detail template')
 directStart();pending={data:a,at:1,direct:true,name:'test.csv',file:new Blob(['raw'])};go(0);verify()
 $('quickName').value='QA'
 await acceptSheet();ok(rows.length===4&&current().files.length===1,'import')
 for(let i of [0,1,2,3,4,5,6,7]){go(i);verify();if(i===4)ok($('content').innerHTML.includes('完整配对'),'stats page')}
 current().finding='hidden';pack()
 let old=book,copy=validateBackup(JSON.parse(JSON.stringify({format:'DL3',profile,rounds:book.rounds,active:0})))
 const archive=JSON.stringify({format:'DL3',...copy})
 await recover(new Blob([archive]))
 ok(book!==old&&current().finding==='hidden'&&rows.length===4,'JSON recovery')
 ok(copy.rounds[0].finding==='hidden'&&copy.rounds[0].files[0].data.endsWith('cmF3'),'backup')
 shareDesign(book);ok(!$('preview').innerHTML.includes('hidden')&&!$('preview').innerHTML.includes('cmF3'),'private');$('preview').close()
 newBook({...profile,name:'copy'});ok(!rows.length&&!current().files.length&&!current().finding,'isolation')
 enter(old,0);old.rounds.push({...fresh(),label:'Second'});enter(old,1);ok(!rows.length,'new round')
 enter(old,0);ok(rows.length===4&&current().finding==='hidden','restore round')
 startPractice();verify()
 ok(pending.data.length===61&&pending.goal==='train','practice preview')
 $('quickName').value='模拟活率'
 await acceptSheet();verify()
 ok(profile.mode==='train'&&roles.join()==='id,g,-,x,y','direct training')
 ok(templateRows(profile).length===1&&templateRows(profile)[0].join()===h.join(),'blank training schema')
 confirmed=true
 const checkPractice=check()
 ok(!checkPractice.issues.length&&checkPractice.groups===5,'grouped practice')
 result=validate(checkPractice.data,false)
 ok(fmt(result.value)===1.746&&fmt(result.predict([2.5]))===92.235,'reproducible validation')
 pack()
 const loaded=validateBackup(JSON.parse(JSON.stringify({format:'DL3',profile,rounds:book.rounds,active:0})))
 ok(loaded.rounds[0].rows.length===60&&loaded.profile.mapping===JSON.stringify(roles),'training backup')
 shareDesign(book)
 ok(!$('preview').innerHTML.includes('S001')&&!$('preview').innerHTML.includes('cmF3'),'example template privacy')
 $('preview').close()
 ok(trainingMap(['独立样本编号','批次','其他编号','读数','时间']).join()==='id,g,-,-,-','no unknown targets')
 edit(3,'-');ok(!confirmed&&!result&&mappingHint().includes('待指定'),'role change clears validation')
 ok(!book.profile.mapping.includes('"x"'),'role change updates template')
 await writing
}
if(process.argv[2]==='browser'){
 const script='let ticks=0;function pump(){if(++ticks<5000&&!document.body.innerText.startsWith("QA ")){document.title=String(ticks);for(let i=0;i<25000;i++)Math.random();setTimeout(pump,1)}}pump();initLab().then(async()=>{await ('+suite.toString()+')();clearTimeout(timer);if(!db||dirty)throw Error("persistence");const stored=await dbOp("readonly",s=>s.getAll());if(!stored.some(b=>b.rounds[0].rows.length===4))throw Error("readback");document.body.innerText="QA PASS"}).catch(e=>document.body.innerText="QA ERROR "+e.stack)'
 fs.writeFileSync(require('node:path').join(__dirname, '../qa-local.html'),html.replace('digital-lab-v3','digital-lab-qa-'+Date.now()).replace(/initLab\(\)\s*<\/script>/,()=>script+'\n</script>'))
}else{
 const nodes={},ctx={innerWidth:1280,console,Blob,structuredClone,crypto,clearTimeout,setTimeout,window:{scrollTo(){},addEventListener(){}},document:{getElementById(k){return nodes[k]??={showModal(){},close(){}}}},FileReader:class{readAsDataURL(){this.result='data:;base64,cmF3';this.onload()}}}
 vm.runInNewContext(code.replace(/\ninitLab\(\)\s*$/,'')+'\n;('+suite.toString()+')()',ctx).then(()=>console.log('v0.5 workflow tests passed')).catch(e=>{console.error(e);process.exitCode=1})
}
