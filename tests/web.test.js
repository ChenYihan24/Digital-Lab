// Smoke-test the built page on WebViews without optional browser APIs.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const script=fs.readFileSync(require('node:path').join(__dirname, '../classic.html'),'utf8').split('<script>')[1].split('</script>')[0]
async function run(wechat,stalled){
 const nodes={},events={},site='https://chenyihan24.github.io'
 let request={},closed=false
 const ctx={innerWidth:1280,
  navigator:{userAgent:wechat?'Mobile MicroMessenger/8.0':'Safari'},
  location:{protocol:'https:',origin:site,pathname:'/Digital-Lab/',search:'?private=1'},
  window:{scrollTo(){},addEventListener(k,f){events[k]=f}},
  document:{getElementById(k){return nodes[k]??={hidden:true,select(){},focus(){}}}},
  crypto:{getRandomValues:b=>crypto.getRandomValues(b)},
  clearTimeout,setTimeout:(f,ms)=>ms===8000?setTimeout(f,15):null,
  indexedDB:{open(){if(!stalled)throw Error('storage unavailable');return request}}
 }
 const exec=code=>vm.runInNewContext(code,ctx)
 exec('Object.hasOwn=undefined;Array.prototype.at=undefined;String.prototype.replaceAll=undefined')
 await exec(script)
 assert.equal(nodes.wechat.hidden,!wechat)
 assert.match(nodes.content.innerHTML,/微球制备示例/)
 assert.match(nodes.saveState.textContent,/临时模式/)
 assert.match(nodes.edition.textContent,/网页版/)
 if(stalled){
  request.result={close(){closed=true}}
  request.onsuccess()
  await new Promise(resolve=>setImmediate(resolve))
  assert.ok(closed)
  assert.equal(exec('db'),null)
 }
 await exec('copySite()')
 assert.equal(nodes.siteURL.value,site+'/Digital-Lab/')
 assert.equal(nodes.siteURL.hidden,false)
 exec('example()')
 assert.equal(exec('rows.length'),40)
 exec('saveDemo()')
 assert.match(exec('book.id'),/^[a-f0-9]{32}$/)
 assert.doesNotThrow(()=>exec('validProfile(profile)'))
 assert.equal(exec('esc("<&>")'),'&lt;&amp;&gt;')
}
Promise.all([run(true,true),run(false,false)]).then(()=>console.log('WebView fallback tests passed'))
