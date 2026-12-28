const fs=require('node:fs'),read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n')
const scripts=['model.js','import.js','planner.js','gaussian.js','gp-ui.js','survey.js','workspace.js','intake.js','plots.js','history.js','guide.js','assistant.js','model-prompts.mjs','ai-engine.js','assistant-ui.js','app.js']
fs.writeFileSync('index.html',read('shell.html').replace('/*STYLE*/',()=>read('style.css')).replace('/*SCRIPT*/',()=>scripts.map(f=>read(f).replace(/^export const modelInstructions=/,'const modelInstructions=')).join('\n;\n')))

