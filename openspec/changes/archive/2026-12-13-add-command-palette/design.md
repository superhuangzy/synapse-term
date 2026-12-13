# Design

## Context

工作区快捷键集中在 `app.tsx` 的全局 `keydown` 处理器（`Ctrl/Cmd+T`、`Ctrl/Cmd+W`、`Ctrl+Tab`、`Ctrl/Cmd+1..9`、`Ctrl/Cmd+F`、`Ctrl/Cmd+,`、`Ctrl/Cmd+=/-/0`），xterm 通过 `attachCustomKeyEventHandler` 放行这些组合。现有动作分散在 `useSessionWorkspace`/`useMcpWorkspace`（拆分后）与多个弹窗状态中。没有快捷键文档。约束见 proposal.md 与 `desktop-terminal` 的快捷键/模态要求。

## Goals / Non-Goals

**Goals:**

- 用单一可搜索入口暴露工作区常用动作，并保持现有快捷键行为不变。
- 命令可用性与当前 Session/共享状态一致，禁用项有原因。
- 键盘导航完整，焦点正确归还。
- 补齐快捷键参考文档，并与面板提示一致。

**Non-Goals:**

- 不实现可配置快捷键、快捷键冲突检测或用户自定义绑定。
- 不把命令面板扩展到 MCP 工具调用、外部客户端或设置文件编辑。
- 不替代现有按钮、菜单或快捷键；面板是并列入口。
- 不引入新的 preload/IPC 通道。

## Decisions

### 1. 命令注册表是纯数据 + 回调，由 workspace hook 构建

定义 `CommandPaletteItem`：`id`、`label`、`keywords`、`shortcut?`、`enabled`、`disabledReason?`、`run()`。`useCommandPalette` 用 `useMemo` 从当前 Session、共享集合与现有回调构建注册表；过滤与可用性判断是纯函数，单独测试。选择纯数据：命令目录可枚举、可测试，避免在 JSX 中散落条件。替代方案是为每个动作写一个组件，重复且难以统一键盘行为。

### 2. 面板组件使用 combobox/listbox 语义，焦点留在输入框

`CommandPalette` 渲染模态层：搜索输入框（`role="combobox"`、`aria-activedescendant`）与 `role="listbox"` 列表；方向键移动 `activeIndex`，`Enter` 执行，`Escape` 关闭。选择项通过 `scrollIntoView({ block: 'nearest' })` 保持可见。选择焦点留在输入框而非列表项，避免 Tab 顺序与 xterm 焦点竞争。替代方案是 roving tabindex，键盘实现更复杂且对屏幕阅读器收益有限。

### 3. 快捷键接入现有全局处理器，面板打开时优先处理

`useWorkspaceShortcuts` 增加 `Ctrl/Cmd+Shift+P`：面板已打开时关闭；其他阻塞模态打开时忽略；否则打开。xterm 的 `attachCustomKeyEventHandler` 增加对该组合放行，确保终端聚焦时也能打开。选择复用现有处理器：所有全局键位在同一处维护，避免两套监听器竞争。替代方案是面板自带 window 监听，会与现有 `hasBlockingModal` 判定重复。

### 4. 执行顺序：先关闭面板，再运行命令

`run()` 由面板在关闭后调用，避免“新建会话弹窗与面板叠加”。非模态命令（下一个会话、缩放）关闭后把焦点归还终端；模态命令（新建、重命名、共享、关闭确认）由目标弹窗接管焦点。选择先关闭：符合“面板是入口而非容器”的定位，也避免 `hasBlockingModal` 状态叠加。

### 5. 快捷键文档与面板提示共用常量，文档用测试锁定

新增 `renderer/workspace/shortcuts.ts` 导出 `WORKSPACE_SHORTCUTS`（键位、平台显示、说明），面板提示从该常量读取；`docs/reference/shortcuts.md` 按同一清单编写，并增加一个轻量测试断言文档包含每个快捷键标识，防止文档漂移。选择常量 + 文档测试：不引入文档生成器，成本低且能捕获遗漏。

## Risks / Trade-offs

- [命令注册表依赖大量回调，`useMemo` 依赖遗漏会导致可用性过期] → 注册表构建函数保持纯函数并逐项传入依赖；测试覆盖状态变化后的启用/禁用。
- [面板与 xterm 的键盘事件竞争] → xterm 显式放行 `Ctrl/Cmd+Shift+P`；面板打开时全局处理器优先关闭/忽略其他动作。
- [焦点归还在模态命令后误抢] → 仅非模态命令调用 `requestTerminalFocus()`；模态命令由目标弹窗聚焦。
- [快捷键文档与实现漂移] → 共用常量 + 文档测试；新增快捷键必须同时更新常量与文档。
- [命令列表过长影响可发现性] → 按关键词与分组排序；首屏优先展示会话与导航命令。

## Migration Plan

无数据迁移。面板为新增入口，现有快捷键与按钮保持不变。回滚为移除面板组件、快捷键分支与文档页，不影响 Session 或设置。安全停止条件：若面板导致终端键盘输入异常，先移除全局快捷键分支，保留组件与文档。

## Open Questions

（无）
