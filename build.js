const fs=require('fs'),read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n')
const scripts=['model.js','import.js','planner.js','gaussian.js','assistant.js','model-prompts.mjs','ai-engine.js','plots.js','desk.js','studio.js','grid.js','records.js','measure.js','inference.js','optimize.js','report.js']
const bundle=scripts.map(f=>read(f).replace('export const modelInstructions={',"const modelInstructions={summary:'用两三句中文解读这份数字汇总，区分实测与预测，不补充数据，不作因果推断。仅返回 JSON 对象，唯一字段 explanation。',").replace("task==='help'?{explanation:string}","['help','summary'].includes(task)?{explanation:string}")).join('\n;\n')
new Function(bundle)
fs.writeFileSync('index.html',read('studio.html').replace('/*STYLE*/',()=>read('studio.css')).replace('/*SCRIPT*/',()=>bundle+'\n;launchStudio()'))
