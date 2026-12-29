const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')

const pages = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/classic.html', 'classic.html'],
])

http.createServer((req, res) => {
  const page = pages.get(req.url.split('?')[0])
  if (!['GET', 'HEAD'].includes(req.method) || !page) {
    return res.writeHead(404).end()
  }
  const html = fs.readFileSync(path.join(__dirname, '..', page))
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(html)
}).listen(Number(process.env.PORT || 8080), process.env.HOST || '0.0.0.0')
