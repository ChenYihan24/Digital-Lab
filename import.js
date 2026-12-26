function csvParse(t){
 const sep=t.split(/\r?\n/)[0].includes('\t')?'\t':','
 let rows=[],row=[],s='',quoted=false
 for(let i=0;i<t.length;i++){
  let c=t[i]
  if(c==='"'){if(quoted&&t[i+1]==='"'){s+='"';i++}else quoted=!quoted}
  else if(!quoted&&(c===sep||c==='\n')){row.push(s.trim());s='';if(c==='\n'){rows.push(row);row=[]}}
  else s+=c
 }
 if(quoted)throw Error('CSV 引号没有闭合')
 rows.push([...row,s.trim()]);return rows
}
async function excel(buf){
 const dv=new DataView(buf),u=i=>dv.getUint16(i,true),w=i=>dv.getUint32(i,true),dec=new TextDecoder()
 let i=buf.byteLength-22,files=new Map(),budget=0
 while(i>=0&&w(i)!==0x06054b50)i--
 if(i<0)throw Error('无法识别 XLSX 压缩结构')
 let count=u(i+10),pos=w(i+16)
 for(let j=0;j<count;j++){
  let name=dec.decode(buf.slice(pos+46,pos+46+u(pos+28))),start=w(pos+42)
  files.set(name,[start+30+u(start+26)+u(start+28),w(pos+20),u(pos+10)])
  pos+=46+u(pos+28)+u(pos+30)+u(pos+32)
 }
 async function xml(name){
  if(!files.has(name))throw Error('工作表结构不支持，请另存为 CSV')
  let [a,n,m]=files.get(name),stream=new Blob([buf.slice(a,a+n)]).stream()
  if(m===8){
   try{stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))}
   catch{throw Error('当前浏览器不支持 XLSX 解压，请另存为 CSV 或使用新版浏览器')}
  }
  else if(m)throw Error('不支持该压缩方式')
  let reader=stream.getReader(),chunks=[]
  while(true){let {value,done}=await reader.read();if(done)break
   if((budget+=value.length)>16000000){reader.cancel();throw Error('解压数据过大，请拆分表格')}chunks.push(value)}
  let raw=await new Blob(chunks).text()
  if(/<!DOCTYPE/i.test(raw))throw Error('不支持此 XML')
  let doc=new DOMParser().parseFromString(raw,'application/xml')
  if(doc.querySelector('parsererror'))throw Error('工作簿 XML 无法解析')
  return doc
 }
 let wb=await xml('xl/workbook.xml'),rel=await xml('xl/_rels/workbook.xml.rels')
 let sheets=[...wb.getElementsByTagNameNS('*','sheet')],idx=0
 if(sheets.length>1){let s=prompt('输入要读取的工作表序号\n'+sheets.map((x,i)=>(i+1)+' · '+x.getAttribute('name')).join('\n'),'1');idx=Number(s)-1}
 if(!sheets[idx])throw Error('未选择有效工作表')
 let path=[...rel.getElementsByTagNameNS('*','Relationship')].find(x=>x.getAttribute('Id')===(sheets[idx].getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||sheets[idx].getAttribute('r:id')))?.getAttribute('Target')
 if(!path)throw Error('找不到工作表，请另存为 XLSX 或 CSV')
 let sheet=await xml(path.startsWith('/')?path.slice(1):'xl/'+path)
 let strings=files.has('xl/sharedStrings.xml')?[...(await xml('xl/sharedStrings.xml')).getElementsByTagNameNS('*','si')].map(e=>e.textContent):[]
 return [...sheet.getElementsByTagNameNS('*','row')].map(r=>{
  let out=[]
  for(let c of r.getElementsByTagNameNS('*','c')){
   let col=0;for(let ch of c.getAttribute('r').match(/[A-Z]+/)[0])col=col*26+ch.charCodeAt()-64
   let t=c.getAttribute('t'),v=c.getElementsByTagNameNS('*','v')[0]?.textContent??''
   out[col-1]=t==='s'?strings[+v]:t==='inlineStr'?c.textContent:t==='e'?'':v
  }
  return out
 })
}
function normalize(a){
 a=a.filter(r=>r.some(v=>String(v??'').trim()))
 let h=Array.from(a.shift()||[],x=>String(x??'').trim())
 if(!h.length||h.some(x=>!x)||new Set(h).size!==h.length)throw Error('首行列名不能为空或重复')
 if(!a.length||h.length>80||a.length>5000||a.some(r=>r.length>h.length))throw Error('请提供 1–5000 行、最多 80 列的矩形数据，首行为表头')
 return [h,...a.map(r=>h.map((_,i)=>String(r[i]??'').trim()))]
}
if(typeof module!=='undefined')module.exports={csvParse,normalize}

