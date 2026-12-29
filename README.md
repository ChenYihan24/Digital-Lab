# Digital Lab

Digital Lab 是一个在浏览器中运行的多轮实验工作台。研究者可以设计首轮实验，导入每轮结果，评估回归模型，并根据预测与不确定性选择下一轮条件。

**[打开 v1.0 工作站](https://chenyihan24.github.io/Digital-Lab/?v=1.0.0)** · [使用指南](docs/quickstart.md) · [模型与连接](ASSISTANT.md) · [旧版工作台](https://chenyihan24.github.io/Digital-Lab/classic.html)

## 第一次使用

1. 点击「打开模拟项目」，用两轮模拟数据熟悉操作。要录入自己的实验，选择「新建项目」或「快速分析数据」。
2. 在「实验记录」核对轮次、样本编号和重复。支持 Excel、CSV、TSV、图像和 FCS 文件，具体限制见[使用指南](docs/quickstart.md)。
3. 比较验证误差与均值基准，再到「下一轮推荐」检查候选条件。确认方案后，在对应轮次回填实测值。

项目保存在当前浏览器和站点中。清理浏览器或更换设备前，请导出项目备份，另存仅通过路径引用的原始文件。备份可能包含未加密的实验数据和附件。

## 本地运行

离线使用可直接打开根目录的 `index.html`。开发时使用 Node.js 22 或更高版本，无需安装第三方依赖。

```sh
npm run build
npm run check
npm start
```

打开 [http://localhost:8080](http://localhost:8080)。已有发布页时可直接启动。更多命令见[开发指南](docs/development.md)。

## 仓库导航

| 目录 | 内容 |
| --- | --- |
| [src/studio/](src/studio/) | v1.0 界面、项目、轮次、文件、建模和报告 |
| [src/core/](src/core/) | 两版共用的数据解析、实验设计、模型、绘图和助手 |
| [src/classic/](src/classic/) | 旧版界面和兼容流程 |
| [scripts/](scripts/) | 双页构建、本地服务、Windows 本机模型启动脚本 |
| [tests/](tests/) | 两版工作流、算法、导入和代理测试 |
| [docs/](docs/) | 使用与开发指南、[历史文档](docs/classic/)和图片 |
| [examples/](examples/) | 可选的模型代理示例 |

`index.html` 和 `classic.html` 是构建生成的单页文件，保留在根目录以兼容现有网址和离线下载。请在 `src/` 中修改功能。

## 许可

[MIT](LICENSE)
