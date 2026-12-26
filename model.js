// Seeded random forest. Numeric predictors, categorical or continuous outcome.
function forest(rows,cls,seed=42){
 const p=rows[0].x.length, rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 function leaf(a){
  if(!cls)return a.reduce((s,r)=>s+r.y,0)/a.length
  let count=new Map
  for(let r of a)count.set(r.y,(count.get(r.y)||0)+1)
  return [...count].sort((a,b)=>b[1]-a[1])[0][0]
 }
 function loss(a){
  if(!cls){let m=leaf(a);return a.reduce((s,r)=>s+(r.y-m)**2,0)}
  let map=new Map
  for(let r of a)map.set(r.y,(map.get(r.y)||0)+1)
  return a.length-[...map.values()].reduce((s,v)=>s+v*v,0)/a.length
 }
 function tree(a,d){
  if(d===7||a.length<4||loss(a)<1e-12)return leaf(a)
  let best=Infinity,split,cols=Array.from({length:p},(_,i)=>i)
  for(let u=0;u<Math.ceil(Math.sqrt(p));u++){
   let j=cols.splice(Math.floor(rnd()*cols.length),1)[0],b=a.slice().sort((x,y)=>x.x[j]-y.x[j])
   for(let k=2;k<=a.length-2;k+=Math.max(1,Math.floor(a.length/24))){
    if(b[k-1].x[j]===b[k].x[j])continue
    let l=b.slice(0,k),r=b.slice(k),score=loss(l)+loss(r)
    if(score<best){best=score;split={j,t:(l[l.length-1].x[j]+r[0].x[j])/2,l,r}}
   }
  }
  if(!split)return leaf(a)
  return {...split,l:tree(split.l,d+1),r:tree(split.r,d+1)}
 }
 const trees=Array.from({length:40},()=>tree(rows.map(()=>rows[Math.floor(rnd()*rows.length)]),0))
 return {base:leaf(rows),predict:x=>leaf(trees.map(n=>{while(typeof n==='object')n=x[n.j]<=n.t?n.l:n.r;return {y:n}}))}
}
function validate(data,cls){
 const groups=[...new Set(data.map(r=>r.g))],k=Math.min(5,groups.length)
 if(k<2)throw Error('需要至少两个独立组')
 const results=[],folds=[]
 const score=(a,key)=>cls?[...new Set(a.map(r=>r.y))].map(c=>{let sub=a.filter(r=>r.y===c);return sub.filter(r=>r[key]===c).length/sub.length}).reduce((s,x)=>s+x,0)/new Set(a.map(r=>r.y)).size:a.reduce((s,r)=>s+Math.abs(r.y-r[key]),0)/a.length
 for(let f=0;f<k;f++){
  let test=data.filter(r=>groups.indexOf(r.g)%k===f),train=data.filter(r=>groups.indexOf(r.g)%k!==f)
  if(train.length<4||new Set(train.map(r=>r.y)).size<2||cls&&test.some(r=>!train.some(t=>t.y===r.y)))throw Error('部分训练折样本过少或缺少类别，请补充跨批次数据。')
  let m=forest(train,cls),a=test.map(r=>({...r,p:m.predict(r.x),base:m.base,fold:f+1}))
  folds.push([f+1,train.length,test.length,score(a,'p'),score(a,'base')]);results.push(...a)
 }
 return {value:score(results,'p'),baseline:score(results,'base'),folds,results,...forest(data,cls)}
}
if(typeof module!=='undefined')module.exports={forest,validate}

