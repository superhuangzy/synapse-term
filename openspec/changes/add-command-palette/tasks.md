# Tasks

## 1. 快捷键参考文档

- [ ] 1.1 新增 `docs/reference/shortcuts.md`，按工作区、终端、命令面板与设置分组列出全部快捷键，并在 `docs/README.md` 建立入口；运行 `pnpm format:check` 与 `pnpm docs:check`

## 2. 命令注册表与可用性

- [ ] 2.1 先补失败测试：过滤函数按标题与关键词匹配、无结果返回空、禁用命令不可执行并带原因；运行测试确认红
- [ ] 2.2 在 `renderer/workspace/` 实现 `CommandPaletteItem` 类型、`WORKSPACE_SHORTCUTS` 常量与命令注册表构建函数；运行 2.1 用例转绿

## 3. 面板组件与键盘交互

- [ ] 3.1 先补失败测试：`Ctrl/Cmd+Shift+P` 打开/关闭、`Escape` 关闭并归还焦点、方向键移动选择、`Enter` 执行、空结果不执行；运行测试确认红
- [ ] 3.2 实现 `CommandPalette` 模态组件（combobox/listbox、自动聚焦、滚动保持可见）；运行 3.1 用例转绿

## 4. 工作区接入

- [ ] 4.1 在拆分后的 workspace hooks 中构建命令注册表，接入打开状态与执行顺序（先关闭面板再运行命令），并在 xterm 键盘处理器中放行 `Ctrl/Cmd+Shift+P`；特征测试通过
- [ ] 4.2 补充文档一致性测试：`docs/reference/shortcuts.md` 包含 `WORKSPACE_SHORTCUTS` 中的每个快捷键标识；运行测试通过

## 5. 整体验证

- [ ] 5.1 运行 `pnpm verify`、`pnpm test:e2e`、真实 Electron 键盘冒烟（终端聚焦时打开面板、执行新建与搜索、焦点归还）、`npx -y @fission-ai/openspec validate add-command-palette --strict` 与 `git diff --check`，记录实际结果
