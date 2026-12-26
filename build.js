const fs=require('node:fs'),read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n')
fs.writeFileSync('index.html',read('shell.html').replace('/*STYLE*/',()=>read('style.css')).replace('/*SCRIPT*/',()=>['model.js','import.js','planner.js','survey.js','workspace.js','intake.js','plots.js','history.js','guide.js','app.js'].map(read).join('\n;\n')))

