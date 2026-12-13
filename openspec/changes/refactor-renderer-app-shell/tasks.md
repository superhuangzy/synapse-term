# Tasks

## 1. 特征测试基线

- [ ] 1.1 使用 `createMockDesktopApi` 挂载 `App`，新增特征测试覆盖初始加载、创建/切换/关闭 Session、审批到达与裁决、搜索开关、Ctrl+T/Ctrl+F/Ctrl+W 与设置视图切换；运行测试确认当前行为全绿并记录基线

## 2. 提取 hooks

- [ ] 2.1 提取 `useThemeState` 与 `useTerminalSearch` 到 `renderer/workspace/`，保持 effect 依赖与订阅顺序不变；运行 1.1 特征测试全绿
- [ ] 2.2 提取 `useSessionWorkspace`（Session 列表、活动 Session、环境、输出历史、创建/关闭/重启/重命名与聚焦）；运行特征测试全绿，并核对 `outputHistoryRef` 行为未变
- [ ] 2.3 提取 `useMcpWorkspace`（共享集合、审批请求、执行状态、Sharing 对话框与裁决）；运行特征测试全绿，并核对审批订阅顺序未变
- [ ] 2.4 提取 `useWorkspaceShortcuts`，保持键位、`hasBlockingModal` 判定与依赖数组一致；运行特征测试全绿

## 3. 提取展示组件

- [ ] 3.1 提取 `WorkspaceHeader`（品牌、SessionTabList、工具按钮、设置入口），保留类名、ARIA 与 `data-testid`；运行特征测试与 `pnpm test:e2e` 通过
- [ ] 3.2 提取 `TerminalPane`（空状态、外部执行状态、会话终态横幅、TerminalView 列表与搜索栏），保留 DOM 层级与样式类；运行特征测试与 E2E 通过
- [ ] 3.3 提取 `WorkspaceOverlays`（上下文菜单、全部会话、新建/重命名/关闭确认、Sharing、审批卡片、错误提示），保留焦点与键盘行为；运行特征测试与 E2E 通过

## 4. 收敛组合入口

- [ ] 4.1 将 `app.tsx` 收敛为视图切换与 hooks/组件装配，删除已迁移的本地状态与 JSX；确认文件显著缩短（目标 200 行以内）且 `pnpm verify` 通过

## 5. 整体验证

- [ ] 5.1 运行 `pnpm verify`、`pnpm test:e2e`、`npx -y @fission-ai/openspec validate refactor-renderer-app-shell --strict` 与 `git diff --check`；在真实 Electron 窗口完成一次创建/切换/搜索/审批/设置往返冒烟，确认无视觉与交互差异，并记录实际结果
