# 开发指南

[返回首页](../README.md) · [新版使用指南](quickstart.md) · [旧版资料](classic/README.md)

## 定位源码

| 任务 | 主要文件 |
| --- | --- |
| 项目、存储与迁移 | [desk.js](../src/studio/desk.js)、[studio.js](../src/studio/studio.js) |
| 样本编辑、表格导入与原始文件 | [grid.js](../src/studio/grid.js)、[records.js](../src/studio/records.js)、[measure.js](../src/studio/measure.js) |
| 验证、推荐与报告 | [inference.js](../src/studio/inference.js)、[optimize.js](../src/studio/optimize.js)、[report.js](../src/studio/report.js) |
| 两版共用算法 | [model.js](../src/core/model.js)、[planner.js](../src/core/planner.js)、[gaussian.js](../src/core/gaussian.js) |
| 页面模板和样式 | [新版](../src/studio/) 的 studio.html、studio.css 与[旧版](../src/classic/)的 shell.html、style.css |

## 修改与验证

从仓库根目录运行以下命令。项目只依赖 Node.js 22+ 内置模块。

| npm 命令 | 直接运行 Node.js | 用途 |
| --- | --- | --- |
| `npm run build` | `node scripts/build.js` | 生成两个单页 |
| `npm test` | `node --test` | 测试当前生成的页面、共用模块和代理示例 |
| `npm run check` | `node scripts/build.js --check && node --test` | 先检查生成文件是否与源码一致，再运行测试 |
| `npm start` 或 `npm run dev` | `node scripts/server.cjs` | 启动本地服务 |

[构建脚本](../scripts/build.js) 按列表顺序拼接脚本，内联样式并检查语法。新增浏览器模块时请更新相应列表。共用模块的改动可能影响两个页面。模型提示文件同时用于浏览器和可选代理，构建时会为新版加入报告解读任务。

服务默认监听 `0.0.0.0:8080`，可通过 `HOST` 和 `PORT` 修改。仅限本机访问时请把 `HOST` 设为 `127.0.0.1`。服务只提供首页和旧版页面。静态托管时保持两个页面同目录，继续使用原站点来源以便浏览器读取已有项目。

## 提交前

1. 修改源码后重新构建，运行 `npm run check`。检查 `git diff`，将有变化的生成页与源码一起提交。
2. 涉及界面或存储的改动，用模拟项目验证新建、导入、轮次切换、推荐和备份恢复。旧版浏览器测试参见[历史快速入门](classic/QUICKSTART.md)。
3. 只提交代码、文档与脱敏的模拟样例。原始数据、项目备份、录屏、模型和访问密钥留在仓库外。根目录的 `data/`、`backups/` 和 `recordings/` 已加入忽略规则。
