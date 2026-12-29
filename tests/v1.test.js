const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const script=fs.readFileSync(require('node:path').join(__dirname, '../index.html'),'utf8').split('<script>')[1].split('</script>')[0].replace(/;launchStudio\(\)\s*$/,'')
const nodes={},document={querySelector:()=>({checked:true}),getElementById(id){return nodes[id]??={value:'',classList:{add(){}},open:false,showModal(){this.open=true},close(){this.open=false},scrollIntoView(){},insertAdjacentHTML(where,s){this.innerHTML+=s},querySelector(){return null}}}}
const suite=async()=>{
 const verify=()=>{for(const el of Object.values(nodes))for(const m of (el.innerHTML||'').matchAll(/on(?:input|click|change|keydown|dblclick|paste)="([^"]*)"/g))new Function(m[1].replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&amp;','&').replaceAll('&gt;','>').replaceAll('&lt;','<'))}
 const set=values=>Object.entries(values).forEach(([id,v])=>$(id).value=String(v))
 home();verify();wizard();draftV.name='Test';wizardNext();draftV.x.push(xDef('A'));draftV.y.push(yDef('B'));renderFields();verify()
 wizardNext();wizardNext();finishWizard('next')
 set({ruleV:'cover',objV:0,repsV:2,kappa:1})
 proposeV();verify();assert.equal(P.proposal.points.length,4);acceptOffer();verify()
 assert.equal(R.rows.length,8)
 const raw=R.rows.map(a=>asRow(a,R))
 raw.forEach((r,i)=>r[6]=String(2*Number(r[5])+i%2))
 sheetStart();mapSheet([colsV(P),...raw])
 set({sheetMode:'update',sheetNo:1,readingAgg:'均值'})
 ;['id','round','c','rep','batch','x0','y0','fail','note'].forEach((t,j)=>$('mapping'+j).value=t)
 prepareSheet();verify();await applySheet();assert.equal(validRows().length,8)
 assert.equal(mergeMeasures([['1'],['3'],['100']],true)[0],'3')
 assert.throws(()=>commitCells([[1,0,R.rows[0].id]]))
 commitCells([[0,4,'A']]);assert.equal(R.rows[0].batch,'A')
 inspectRow(1,0);verify();closePop()
 set({ruleV:'ei'});goV('next');proposeV();assert.equal(P.proposal.points.length,3)
 assert(P.proposal.points.every(a=>a.state==='未测'&&a.sd>0))
 acceptOffer();assert.equal(R.no,2);assert.equal(P.rounds[0].rows.length,8)
 R.rows.forEach(a=>a.y[0]='11')
 assert.equal(backtest(P,R).length,3);validateV(clone(P))
 demoV()
 for(const tab in tabs){goV(tab);verify();assert(!$('screen').innerHTML.includes('返回项目中心'),tab+': '+$('screen').innerHTML.slice(0,200))}
 for(const how of ['combo','round','batch']){
  set({outcome:0,method:'auto',splitV:how,iters:30})
  trainV();verify();assert.equal(trained.scores.length,4,trained.errors.join())
  assert(trained.scores.every(s=>Number.isFinite(s.mae)))
 }
 set({method:'gp',try0:1,try1:3,batchTry:'1,4\n3,2',mapX:0,mapY:1,mapWhat:'sd'})
 trainV()
 for(let i=0;i<3;i++){tryV(i);assert.equal(trained.trials.length,[2,3,122][i])}
 assert($('mapCanvas').innerHTML.includes('hsl'))
 const d=dataset(P,0,P.rounds)
 const linear=fitV('linear',d.map(a=>({...a,y:5*a.x[0]+3*a.x[1]-2})))
 assert(Math.abs(linear([.3,.6]).mu-1.3)<.0001)
 assert(Math.abs(expected({dir:'max'},0,1,0)-.398942)<1e-5)
 assert(Math.abs(expected({dir:'near',goal:0},0,1,-1)-.368746)<1e-5)
 for(const rule of ['ei','ucb','sd','mean','cover'])for(const obj of ['weight','pareto','1']){
  const opts={rule,obj,forced:'',omit:'6,6',reps:2,kappa:1,count:3,cash:'',cost:''}
  const state=buildOffer(P,opts)
  assert.equal(state.all.length,120)
  assert(state.offer.points.every(a=>a.state==='未测'&&Number.isFinite(a.score)))
  assert.throws(()=>buildOffer(P,{...opts,cost:'1',cash:'3'}))
 }
 assert.equal(paretoV([{u:[1,1]},{u:[1,2]},{u:[2,1]}]).length,2)
 assert.equal(imageStats([255,255,255,255,0,0,0,255],2,1,128)[0][1],127.5)
 const meta='|$PAR|2|$TOT|3|$P1B|32|$P2B|32|$P1N|A|$P2N|B|$BYTEORD|1,2,3,4|$DATATYPE|F|$MODE|L|'
 const header='FCS3.0    '+[58,57+meta.length,58+meta.length,81+meta.length,0,0].map(x=>String(x).padStart(8)).join('')
 const bytes=new Uint8Array(58+meta.length+24);bytes.set(new TextEncoder().encode(header+meta))
 ;[1,4,2,5,3,6].forEach((v,i)=>new DataView(bytes.buffer).setFloat32(58+meta.length+i*4,v,true))
 const fcs=readFCS(bytes.buffer);assert.equal(fcs.features[1][1],2);assert.equal(fcs.features[2][1],5)
 assert.throws(()=>readFCS(bytes.buffer.slice(0,-4)))
 home();sheetStart(true);mapSheet(csvParse('样本编号,轮次,X,Y\nS1,2,1,10\nS2,2,2,20\nS1,3,5,50'))
 set({sheetName:'导入',mapping0:'id',mapping1:'round',mapping2:'x',mapping3:'y',sheetMode:'append'})
 prepareSheet();await applySheet()
 assert.equal(P.rounds.length,2);assert.equal(R.no,3);assert.equal(allRows().length,3)
 const old={profile:{...initial('plan','material'),budget:'3',name:'旧版'},rounds:[{files:[],rows:[],roles:[],h:[]}]}
 migrate(old);assert.equal(P.x.length,2);assert.equal(P.legacy.profile.name,'旧版')
 console.log('PASS: wizard, Maximin, update, repeat aggregation, versioned rounds, views, four models, three validation schemes, heatmap, multiobjective, FCS, pixels, import, migration')
}
vm.runInNewContext(script+'\n;('+suite.toString()+')()',{innerWidth:1280,console,crypto,assert,document,nodes,window:{scrollTo(){}},setTimeout(){},clearTimeout(){},TextDecoder,TextEncoder,Blob}).catch(e=>{console.error(e);process.exitCode=1})
