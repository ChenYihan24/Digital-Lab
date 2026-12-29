const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, 'src', file), 'utf8').replace(/\r\n/g, '\n')

// These scripts share a browser scope. Keep their initialization order explicit.
const base = ['core/model.js', 'core/import.js', 'core/planner.js', 'core/gaussian.js']
const assistant = ['core/assistant.js', 'core/model-prompts.mjs', 'core/ai-engine.js']
const pages = [
  {
    output: 'index.html',
    template: 'studio/studio.html',
    style: 'studio/studio.css',
    scripts: [
      ...base, ...assistant, 'core/plots.js',
      'studio/desk.js', 'studio/studio.js', 'studio/grid.js', 'studio/records.js',
      'studio/measure.js', 'studio/inference.js', 'studio/optimize.js', 'studio/report.js',
    ],
    startup: '\n;launchStudio()',
  },
  {
    output: 'classic.html',
    template: 'classic/shell.html',
    style: 'classic/style.css',
    scripts: [
      ...base, 'classic/gp-ui.js', 'classic/survey.js', 'classic/workspace.js',
      'classic/intake.js', 'core/plots.js', 'classic/history.js', 'classic/guide.js',
      ...assistant, 'classic/assistant-ui.js', 'classic/app.js',
    ],
    startup: '',
  },
]

function replaceOnce(source, marker, value) {
  if (source.split(marker).length !== 2) throw new Error('Expected one occurrence of ' + marker)
  return source.replace(marker, () => value)
}

function script(file, studio) {
  let code = read(file)
  if (file === 'core/model-prompts.mjs') {
    code = replaceOnce(code, 'export const modelInstructions=', 'const modelInstructions=')
    if (studio) {
      code = replaceOnce(code, 'const modelInstructions={',
        "const modelInstructions={summary:'用两三句中文解读这份数字汇总，区分实测与预测，不补充数据，不作因果推断。仅返回 JSON 对象，唯一字段 explanation。',")
    }
  }
  if (studio && file === 'core/ai-engine.js') {
    code = replaceOnce(code, "task==='help'?{explanation:string}", "['help','summary'].includes(task)?{explanation:string}")
  }
  return code
}

function render(page) {
  const bundle = page.scripts.map(file => script(file, page.output === 'index.html')).join('\n;\n') + page.startup
  new Function(bundle) // Syntax check only. The browser runs the script.
  const styled = replaceOnce(read(page.template), '/*STYLE*/', read(page.style))
  return replaceOnce(styled, '/*SCRIPT*/', bundle)
}

const outputs = pages.map(page => [page.output, render(page)])
for (const [file, content] of outputs) {
  const target = path.join(root, file)
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== content) {
      console.error(file + ' is missing or stale. Run npm run build.')
      process.exitCode = 1
    } else {
      console.log('Up to date:', file)
    }
  } else {
    fs.writeFileSync(target, content)
    console.log('Built:', file)
  }
}
