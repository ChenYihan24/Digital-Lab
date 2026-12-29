const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const script=fs.readFileSync(require('node:path').join(__dirname, '../classic.html'),'utf8').split('<script>')[1].split('</script>')[0]
const run=async function(){
 const p={...initial('plan','other'),outputs:'评分',design:'maximin',levels:'A：0..10\nB：-1..1@0.5',times:'2',readings:'3'}
 const S=searchSpace(p)
 assert.equal(S.all.length,55)
 const plan=layout(p).plan
 assert.equal(plan.picked.length,5)
 assert.equal(plan.picked[0].join(),'5,0')
 const planned=[]
 for(const pick of plan.picked){
  const r=S.encode(pick)
  if(planned.length){
   const nearest=a=>Math.min(...planned.map(b=>S.dist(a,b)))
   assert.equal(nearest(r),Math.max(...S.all.map(nearest)))
  }
  planned.push(r)
 }
 const mixed={...p,levels:'X: 0..1@0.2\n类别：A,B,C',exclude:'0.20,B',reference:'0.40,A'}
 assert.equal(combinations(mixed).picked[0].join(),'0.4,A')
 assert.equal(searchSpace(mixed).all.length,17)
 for(const levels of ['A:1..1','A:0..1@0','A:0..100000@1','A:0..10\nA:1,2'])assert.throws(()=>searchSpace({...p,levels}))
 const [head,...detail]=detailRows(p)
 detail.forEach(r=>{r[7]=String(10+Number(r[5])+Number(r[6])+r[4]*.1)})
 const [header,...data]=collapseReadings(p,head,detail.map(r=>r.map(String)),'mean')
 const rr={...fresh(),h:header,rows:data}
 const model=gpPosterior(p,[rr],p.outputs)
 assert.equal(model.n,5);assert.equal(model.df,5);assert.equal(model.free,50)
 assert(model.all.every(a=>a.sd>=0&&Number.isFinite(a.mu)))
 assert(model.all.filter(a=>a.n).every(a=>a.n===2&&Math.abs(a.mu-a.observed)<0.1))
 assert(Math.max(...model.all.filter(a=>a.n).map(a=>a.sd))<Math.max(...model.all.map(a=>a.sd)))
 for(const dir of ['max','min','near']){
  const picks=gpBatch(model,dir,15,0,3,2)
  const value=a=>dir==='max'?a.mu:dir==='min'?-a.mu:-Math.abs(a.mu-15)
  assert.equal(value(picks[0]),Math.max(...model.all.filter(a=>!a.n).map(value)))
  assert.equal(new Set(picks.map(a=>a.idx)).size,3)
 }
 const batch=gpBatch(model,'max','',2,8,2)
 assert(batch.every(a=>!a.n&&a.conditional<=a.sd))
 assert(batch.some(a=>a.conditional<a.sd))
 assert.throws(()=>gpPosterior(p,[rr,rr],p.outputs),/编号/)
 assert.throws(()=>gpPosterior(p,[{...rr,rows:data.slice(0,2)}],p.outputs),/至少/)
 const bad=structuredClone(rr)
 bad.rows[0][5]='-100'
 assert.throws(()=>gpPosterior(p,[bad],p.outputs),/网格/)
 const missing=structuredClone(rr)
 missing.rows.forEach(r=>{if(r[3]===data[0][3])r[7]=''})
 const partial=gpPosterior(p,[missing],p.outputs)
 assert.equal(partial.free,50);assert.equal(partial.skipped,2)
 const neutral=structuredClone(rr)
 neutral.rows.forEach(r=>r[7]='1')
 assert.throws(()=>gpPosterior(p,[neutral],p.outputs),/无变化/)
 const verify=()=>{for(const el of Object.values(nodes))for(const m of (el.innerHTML||'').matchAll(/on(?:input|click|change)="([^"]*)"/g))new Function(m[1])}
 quickSpace();changeDraft('levels',p.levels);previewProject();verify()
 assert.equal(stage,3)
 Object.assign(draft,p);createProject()
 pending={data:[head,...detail],at:0,direct:false,name:'measure.csv',file:new Blob(['data'])}
 $('readingMethod').value='mean'
 await acceptSheet()
 assert.equal(rows.length,10)
 Object.entries({gpMetric:'评分',gpDir:'max',gpGoal:'',gpWeight:'1',gpCount:'3',gpSort:'sd',gpFilter:''}).forEach(([id,value])=>$(id).value=value)
 go(5);verify()
 assert(gpSession,$('gpOutput').innerHTML)
 assert.equal(gpSession.chosen.length,3)
 let file
 saveFile=(name,data)=>{file=csvParse(data)}
 gpExport();assert.equal(file.length,56)
 gpTemplate();assert.equal(file.length,19)
 const state=gpSession
 gpConfirm();verify()
 assert.equal(book.active,1);assert.equal(book.rounds[0].rows.length,10)
 assert.deepEqual(file,csvParse(csv(detailRows(activeDesign()))))
 const backupData=validateBackup(JSON.parse(JSON.stringify({format:'DL3',profile,rounds:book.rounds,active:1})))
 assert.deepEqual(backupData.rounds[1].selection.map(String).join(),state.chosen.map(a=>a.values.join()).join())
 file.slice(1).forEach((r,i)=>{r[7]=String(9+i*.2)})
 pending={data:file,at:0,direct:false,name:'second.csv',file:new Blob(['data'])}
 await acceptSheet();go(5);verify()
 assert.equal(gpSession.model.n,8)
 assert.equal(gpSession.model.df,8)
 assert(gpSession.chosen.every(a=>!a.n))
 gpPractice();verify();assert.equal(gpSession.model.free,114)
 await writing
}
const nodes={},ctx={assert,nodes,innerWidth:1280,console,Blob,structuredClone,crypto,clearTimeout,setTimeout,window:{scrollTo(){},addEventListener(){}},document:{getElementById(k){return nodes[k]??={showModal(){},close(){}}}},FileReader:class{readAsDataURL(){this.result='data:;base64,cmF3';this.onload()}}}
vm.runInNewContext(script.replace(/\ninitLab\(\)\s*$/,'')+'\n;('+run.toString()+')()',ctx).then(()=>console.log('Maximin, GP uncertainty, repeat aggregation, follow-up rounds and restore passed')).catch(e=>{console.error(e);process.exitCode=1})
