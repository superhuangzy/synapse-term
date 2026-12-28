# Tasks

## 1. 提示与选择

- [ ] 1.1 先用命令面板组件测试复现禁用项和空结果仍显示执行提示。按当前项可用性渲染，验证过滤、方向键、恢复和 Enter 回调。同步快捷键参考并检查链接。
- [ ] 1.2 先补浏览器失败用例，再让当前项和禁用原因清晰可辨。用浅深色 360×600 检查滚动首尾、方向键和鼠标、禁用项的名称与原因和键位、焦点及 Enter 实际目标。更新工作区测试矩阵，复核现有术语、ADR、架构与执行边界。

## 2. 整体验证

- [ ] 2.1 运行 `openspec validate clarify-command-palette-selection --strict`、`git diff --check`、`pnpm verify`（含格式和文档链接）、`pnpm build`、`pnpm test:e2e`。以真实 Windows Electron 复核分数缩放、禁用和空结果零写入、退出归焦，记录平台范围与自定义配色核查结果。
