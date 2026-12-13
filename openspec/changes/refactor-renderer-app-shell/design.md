# Design

## Context

`apps/desktop/src/renderer/app.tsx` 当前是单一 `App` 组件：约 20 个 `useState`、10 个 `useEffect`、全部 Session/MCP/搜索/快捷键回调与整页 JSX。已有 `SessionTabList`、`AllSessionsPopover`、`NewSessionModal`、`SettingsWorkspace`、`ApprovalCard`、`ShareDialog`、`ConfirmDialog`、`TerminalView` 等子组件，但编排逻辑仍集中在 `App`。Renderer 只能通过 preload API 工作，拆分不得改变该边界。约束见 proposal.md 与 `docs/architecture/architecture.md`。

## Goals / Non-Goals

**Goals:**

- 把状态与副作用按领域收敛到 hooks，把 JSX 按区域收敛到展示组件，使 `app.tsx` 只保留视图切换与组合。
- 保持 DOM 结构、类名、`data-testid`、ARIA 属性与键盘行为不变，现有 CSS 与 E2E 选择器无需修改。
- 为后续分屏、命令面板、终端外观设置提供可插入的模块边界。

**Non-Goals:**

- 不修复任何已知缺陷（批量关闭 `Promise.all`、字号不持久化、`ESC[2J` 等由后续 change 处理）。
- 不引入状态管理库、React Context 或新的跨包依赖。
- 不改变 preload API、IPC 通道、Session/MCP 行为或视觉样式。
- 不调整组件拆分粒度到“一个文件一个函数”的极端；以可读性与改动风险平衡为准。

## Decisions

### 1. 按领域提取 hooks，而不是迁移到单一 reducer

拆分为 `useSessionWorkspace`、`useMcpWorkspace`、`useWorkspaceShortcuts`、`useTerminalSearch`、`useThemeState`。选择 hooks：现有状态大多是局部 UI 状态，回调依赖 `api` 与少量状态，hooks 可以原样保留依赖数组，行为差异最小。替代方案是单一 `useReducer` 或外部 store，需要重写全部事件处理并重新验证异步顺序，超出“纯结构重构”的范围。

### 2. 展示组件通过显式 props 组合，不引入 Context

`WorkspaceHeader`、`TerminalPane`、`WorkspaceOverlays` 接收所需的回调与状态。选择显式 props：当前组件树深度有限，Context 会隐藏依赖并改变重渲染边界；分屏功能到来时可以再评估按 pane 划分的 Context。替代方案是直接把 hooks 返回值整体透传，仍可接受，但 props 需要按区域裁剪以避免无关重渲染。

### 3. 先建立 App 级特征测试，再逐块搬迁

当前没有 `App` 级测试。先使用 `createMockDesktopApi` 挂载 `App`，覆盖：初始加载、创建/切换/关闭 Session、审批请求到达与裁决、搜索开关、快捷键（Ctrl+T/Ctrl+F/Ctrl+W）、设置视图切换。每提取一个 hook 或组件后运行同一套测试，确保行为不变。选择特征测试而非快照测试：快照会因类名或结构微调大量失败，且不能证明交互行为。

### 4. 保留 ref 与异步顺序，不做“顺手优化”

`outputHistoryRef`、`menuRef`、`terminalSearchInputRef` 继续由组合层持有并传入；`decideApproval`、`closeSession`、`restartSession` 的异步顺序与 `finally` 语义保持原样。拆分不得改变 effect 的依赖数组或注册顺序；`api.mcp.onApproval` 与 `onApprovalClosed` 的订阅顺序必须保持。替代方案是顺便修复竞态或改成 `allSettled`，但那属于行为变更，应由独立 change 承担。

### 5. 文件布局

```
renderer/
  app.tsx                     # 组合入口：view 切换、hooks 装配、顶层布局
  workspace/
    use-session-workspace.ts
    use-mcp-workspace.ts
    use-workspace-shortcuts.ts
    use-terminal-search.ts
    use-theme-state.ts
    workspace-header.tsx
    terminal-pane.tsx
    workspace-overlays.tsx
    types.ts                  # RenameState/ContextMenuState/ShareDialogState 等
```

选择 `workspace/` 子目录而非继续平铺：现有 `sessions/`、`settings/`、`mcp/`、`terminal/` 已按领域分目录，工作区编排属于同一层级的新领域目录，避免 `app.tsx` 同级文件膨胀。

## Risks / Trade-offs

- [Hook 提取改变闭包捕获，导致快捷键或异步回调使用旧状态] → 保持依赖数组逐项一致；特征测试覆盖连续操作；代码审查逐项对照原实现。
- [JSX 搬迁改变 DOM 嵌套，破坏 CSS 或 E2E 选择器] → 保留原有元素层级、类名与 `data-testid`；E2E 与视觉冒烟验证。
- [特征测试依赖 mock API，可能掩盖真实 preload 差异] → mock 仅用于行为基线；真实 Electron 冒烟另行执行，preload 契约测试保持独立。
- [一次性搬迁过大导致 review 困难] → 按 hook/组件分任务提交，每个任务后测试全绿；`App` 收敛放在最后一步。
- [拆分后 props 透传层数增加] → 按区域裁剪 props；若后续分屏需要，再引入 pane 级 Context，不在本 change 预设。

## Migration Plan

无数据或协议迁移。按任务顺序逐块搬迁，每步保持测试通过；`app.tsx` 最终只保留组合职责。回滚为恢复 `app.tsx` 单文件实现并删除新增目录，不涉及运行时状态或持久化格式。安全停止条件：若特征测试无法稳定复现当前行为，暂停拆分，先补齐测试再继续。

## Open Questions

（无）
