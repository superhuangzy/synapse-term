## Why

`apps/desktop/src/renderer/app.tsx` 已增长到约 1248 行：单一 `App` 组件持有约 20 个 `useState`、10 个 `useEffect`、全部 Session/MCP/搜索/快捷键回调与整页 JSX。后续增长项（分屏布局、命令面板、终端外观设置）都落在同一文件，任何一项都会继续放大状态耦合与回归半径。预研（2026-12-13）建议先完成一次纯结构拆分，再开始增长功能。

## What Changes

- 将 Session 工作区状态与操作提取为 `useSessionWorkspace`：Session 列表、活动 Session、环境、创建/关闭/重启/重命名、输出历史与终端聚焦。
- 将 MCP 工作区状态与操作提取为 `useMcpWorkspace`：共享 Session 集合、审批请求、执行状态、Sharing 对话框与裁决动作。
- 将全局快捷键提取为 `useWorkspaceShortcuts`，将终端搜索提取为 `useTerminalSearch`，将主题订阅提取为 `useThemeState`。
- 将工作区 JSX 拆为 `WorkspaceHeader`、`WorkspaceOverlays`、`TerminalPane` 等展示组件；`App` 只保留视图切换与组合职责。
- 本变更 MUST NOT 改变任何 DOM 结构、可观察行为、preload API、IPC 通道或样式；现有测试与 E2E 必须原样通过。
- 为拆分后的关键状态交接补充特征测试（审批交接、Session 关闭、搜索与快捷键），防止重构期间静默改变行为。

## Capabilities

### New Capabilities

（无：纯结构重构，不改变外部可观察行为，已在 `.openspec.yaml` 声明 `skip_specs: true`。）

### Modified Capabilities

（无）

## Impact

- `apps/desktop/src/renderer`：`app.tsx` 缩减为组合入口，新增 `workspace/` 下的 hooks 与展示组件；不新增跨包依赖。
- 测试：新增或调整 Renderer 组件/特征测试；`mock-api.ts` 作为浏览器环境替身保持不变。
- 不涉及 `packages/*`、preload、Main、IPC、设置格式或文档。
- 验证范围：`pnpm verify`、`pnpm test:e2e`、`openspec validate refactor-renderer-app-shell --strict`、`git diff --check`；另做一次真实 Electron 窗口的视觉与交互冒烟，确认拆分无行为差异。
