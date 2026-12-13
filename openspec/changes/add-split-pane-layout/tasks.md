# Tasks

## 1. 布局树纯函数

- [x] 1.1 先补失败测试：拆分替换焦点叶子、关闭折叠父节点、绑定 Session 去重、收集叶子与查找窗格；运行测试确认红
- [x] 1.2 实现 `renderer/workspace/layout/pane-tree.ts` 的 `splitPane`、`closePane`、`bindSession`、`findPane`、`collectLeaves`；运行 1.1 用例转绿

## 2. 窗格渲染与焦点

- [x] 2.1 实现 `SplitPaneLayout` 与 `PaneView`，按叶子渲染 `TerminalPane`，以 `sessionId` 为终端 key，焦点窗格显示可见指示；组件测试覆盖两窗格渲染与焦点切换
- [x] 2.2 实现方向焦点：读取叶子矩形，按 `Ctrl/Cmd+Alt+方向键` 选择最近相邻窗格；测试覆盖左右、上下与嵌套布局，无目标时焦点不变
- [x] 2.3 点击窗格切换焦点并调用终端聚焦，确认输入只进入焦点窗格；组件测试通过

## 3. 拆分与新建 Session

- [x] 3.1 先补失败测试：拆分成功时保留原 Session 并在新窗格创建新 Session；创建失败时布局不变并显示错误；运行测试确认红
- [x] 3.2 在 workspace hooks 中实现水平/垂直拆分（先创建 Session 成功后再改树），接入工具栏按钮与 `Ctrl/Cmd+Shift+D`/`Ctrl/Cmd+Shift+E`；运行 3.1 用例转绿

## 4. 调整比例

- [x] 4.1 实现分隔条的指针拖拽与键盘调整，比例限制在 0.2–0.8，释放后触发终端适配；组件测试覆盖比例更新与最小尺寸
- [x] 4.2 为分隔条补齐 `role="separator"`、可聚焦与方向键操作，确认键盘可达；无障碍测试或人工检查记录

## 5. 关闭与标签联动

- [x] 5.1 关闭窗格复用既有 Session 关闭确认与 `closeSession` 流程，成功后折叠布局；测试覆盖运行中确认、取消与关闭最后一个窗格
- [x] 5.2 标签选择已绑定 Session 时聚焦对应窗格，未绑定 Session 时绑定到焦点窗格且不关闭原 Session；测试覆盖两种路径

## 6. 术语与整体验证

- [x] 6.1 在 `CONTEXT.md` 增加“窗格（Pane）”与“布局树（Layout Tree）”词条，说明布局仅存在于 Renderer 且不构成 Session 所有权；运行 `pnpm format:check` 与 `pnpm docs:check`
- [x] 6.2 运行 `pnpm verify`、`pnpm test:e2e`、真实 Electron 多窗格冒烟（拆分、焦点、拖拽、关闭、重启复位）、`npx -y @fission-ai/openspec validate add-split-pane-layout --strict` 与 `git diff --check`，记录实际结果
