## Why

预研（2026-12-13）确认分屏布局是全仓 0 命中的第一梯队终端能力：用户同时运行多个 Session 时只能在标签间切换，无法并排对照日志、编辑器与远程会话。分屏是纯 Renderer 布局能力，Session 仍是传输无关的本地 PTY，不需要引入主机资产、连接拓扑或新的持久化模型。该功能依赖 `refactor-renderer-app-shell` 先完成，避免继续堆入 1241 行的 `app.tsx`。

## What Changes

- 工作区支持水平与垂直分屏：焦点窗格可拆分为两个，新窗格创建并绑定一个新 Session，原窗格与 Session 保持不变。
- 布局树只存在于 Renderer 内存：每个窗格最多绑定一个 Session，每个 Session 最多出现在一个窗格；应用重启后回到单窗格空状态，不持久化布局。
- 点击窗格切换焦点；`Ctrl/Cmd+Alt+方向键` 按视觉方向移动焦点；只有焦点窗格接收终端输入。
- 窗格间分隔条支持拖拽调整比例，并保持最小尺寸；尺寸变化后终端重新适配。
- 关闭窗格关闭其 Session（运行中需确认），布局树折叠并由相邻窗格填充空间；关闭最后一个窗格回到空状态。
- 标签列表与分屏联动：选择已绑定 Session 的标签聚焦对应窗格；选择未绑定 Session 时绑定到焦点窗格，原 Session 保持运行且仍可从标签列表选择。
- 提供拆分与关闭窗格的工具栏动作与快捷键提示；命令面板接入作为后续任务。
- 布局 MUST NOT 改变 Session 生命周期、Sharing、MCP、输出历史或脱敏语义。

## Capabilities

### New Capabilities

- `split-pane-layout`: 工作区窗格布局树、拆分/关闭/聚焦/调整比例、标签联动与 Renderer 边界。

### Modified Capabilities

（无）

## Impact

- `apps/desktop/src/renderer`：新增 `workspace/layout/` 布局树操作与 `SplitPaneLayout` 组件；`TerminalPane` 支持窗格焦点与尺寸适配；`useSessionWorkspace` 暴露创建/关闭/绑定 Session 的回调。
- 不涉及 `packages/*`、preload、Main、IPC、设置格式或 MCP。
- 依赖：`refactor-renderer-app-shell` 完成后实施；命令面板动作在 `add-command-palette` 完成后补充。
- 验证范围：`pnpm verify`、`pnpm test:e2e`、真实 Electron 多窗格冒烟（拆分、焦点、拖拽、关闭、重启复位）、`openspec validate add-split-pane-layout --strict`、`git diff --check`。
