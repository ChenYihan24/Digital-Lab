const assert=require('node:assert/strict'),{validate}=require('./model.js'),{normalize,csvParse}=require('./import.js')
assert.deepEqual(normalize(csvParse('A,B\r\n"a,b",3\n')),[['A','B'],['a,b','3']])
assert.throws(()=>normalize([['a','a'],[1,2]]))
for(let cls of [true,false]){
 let rows=Array.from({length:40},(_,i)=>({x:[i%10],y:cls?(i%10<5?'N':'Y'):i%10*4,g:Math.floor(i/10)}))
 let r=validate(rows,cls)
 assert.equal(r.results.length,40);assert.equal(r.folds.length,4)
 assert(cls?r.value>r.baseline:r.value<r.baseline)
 assert.equal(validate(rows,cls).value,r.value)
 for(let g=0;g<4;g++)assert.equal(new Set(r.results.filter(t=>t.g===g).map(t=>t.fold)).size,1)
 assert.throws(()=>validate(rows.map(r=>({...r,g:1})),cls))
 console.log(cls?'classification':'regression',r.value,r.baseline)
}
