const fs=require('node:fs'),read=f=>fs.readFileSync(f,'utf8')
fs.writeFileSync('index.html',read('shell.html').replace('/*STYLE*/',()=>read('style.css')).replace('/*SCRIPT*/',()=>['model.js','import.js','planner.js','survey.js','app.js'].map(read).join('\n;\n')))

