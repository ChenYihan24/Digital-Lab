const http=require('node:http'),fs=require('node:fs')
http.createServer((req,res)=>{
 const path=req.url.split('?')[0]
 if(!['GET','HEAD'].includes(req.method)||!['/','/index.html','/classic.html'].includes(path))return res.writeHead(404).end()
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'})
 res.end(fs.readFileSync(__dirname+(path==='/'?'/index.html':path)))
}).listen(Number(process.env.PORT||8080),process.env.HOST||'0.0.0.0')
