const http=require('node:http'),fs=require('node:fs')
const page=fs.readFileSync(__dirname+'/index.html')
http.createServer((req,res)=>{
 if(!['GET','HEAD'].includes(req.method)||!['/','/index.html'].includes(req.url.split('?')[0]))return res.writeHead(404).end()
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'})
 res.end(page)
}).listen(Number(process.env.PORT||8080),process.env.HOST||'0.0.0.0')
