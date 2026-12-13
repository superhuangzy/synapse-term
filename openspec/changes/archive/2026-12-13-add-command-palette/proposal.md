## Why

预研（2026-12-13）确认工作区快捷键全部硬编码在 `app.tsx` 的全局键盘处理器中，`docs/` 全库没有任何快捷键参考页；用户只能从按钮 tooltip 发现 `Ctrl+T` 等少数操作，批量关闭、共享、缩放、搜索等能力缺少可发现入口。命令面板可以把现有动作集中为可搜索、可键盘操作的单一入口，同时用一份快捷键参考页补齐文档缺口。

## What Changes

- 新增命令面板：`Ctrl/Cmd+Shift+P` 打开/关闭，输入即过滤，`ArrowUp`/`ArrowDown` 选择，`Enter` 执行，`Escape` 关闭并归还终端焦点。
- 命令目录至少覆盖：新建会话、关闭当前会话、下一个/上一个会话、重命名当前会话、搜索终端、打开设置、返回工作区、共享/取消共享当前会话、放大/缩小/重置字号、关闭全部会话。
- 命令 MUST 根据当前状态启用或禁用（例如没有活动 Session 时关闭/重命名/共享命令禁用），并显示已有快捷键提示。
- 命令执行 MUST 复用现有 preload API 与工作区回调，不得新增 Session/MCP 语义，不得直接写入 PTY。
- 新增 `docs/reference/shortcuts.md` 快捷键参考页，覆盖工作区、终端、命令面板与设置相关快捷键，并在 `docs/README.md` 建立入口。

## Capabilities

### New Capabilities

- `command-palette`: 可搜索的命令面板、命令可用性、键盘导航、快捷键提示与既有能力复用边界。

### Modified Capabilities

（无）

## Impact

- `apps/desktop/src/renderer`：新增 `command-palette/` 组件与命令注册表；`app.tsx`（拆分后为 workspace hooks）接入打开状态、命令回调与全局快捷键；新增组件与键盘交互测试。
- 不涉及 `packages/*`、preload、Main、IPC、设置格式或 MCP。
- 文档：新增 `docs/reference/shortcuts.md`，更新 `docs/README.md`；必要时在 `docs/guides/terminal-workspace.md` 链接命令面板。
- 依赖：本 change 在 `refactor-renderer-app-shell` 完成后实施，命令注册表落在拆分后的 workspace 模块。
- 验证范围：`pnpm verify`、`pnpm test:e2e`、真实 Electron 键盘冒烟、`openspec validate add-command-palette --strict`、`git diff --check`。
