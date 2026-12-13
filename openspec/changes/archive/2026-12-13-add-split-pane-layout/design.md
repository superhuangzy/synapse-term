# Design

## Context

当前工作区在 `app.tsx` 中渲染一个 `TerminalView` 列表，所有 Session 共享同一个 `activeSessionId`，标签列表负责切换。`TerminalView` 以 Session 为键保留输出历史，尺寸由 `FitAddon` 适配。`refactor-renderer-app-shell` 会把状态拆为 `useSessionWorkspace` 与 `TerminalPane`，本 change 在其上增加布局层。约束见 proposal.md、`desktop-terminal` 的终端交互要求与 `terminal-sessions` 的 Main 所有权边界。

## Goals / Non-Goals

**Goals:**

- 支持水平/垂直分屏、焦点切换、拖拽比例与关闭窗格。
- 每个窗格绑定一个 Session，布局完全由 Renderer 持有。
- 标签列表与窗格绑定一致，不关闭或重启未操作的 Session。
- 纯布局操作可独立测试，终端实例不因布局变化被无谓重建。

**Non-Goals:**

- 不持久化布局、不跨窗口同步、不做拖拽标签到窗格。
- 不实现窗格内多标签、浮动窗格或最大化/全屏窗格。
- 不改变 Session 创建、关闭、Sharing、MCP 或输出历史语义。
- 不新增 preload/IPC 或 Main 侧布局状态。

## Decisions

### 1. 布局树使用可判别联合，操作实现为纯函数

```ts
type PaneLeaf = { type: 'pane'; paneId: string; sessionId?: string };
type PaneSplit = { type: 'split'; direction: 'row' | 'column'; ratio: number; first: LayoutNode; second: LayoutNode };
type LayoutNode = PaneLeaf | PaneSplit;
```

`splitPane`、`closePane`、`bindSession`、`findPane`、`collectLeaves` 均为纯函数，输入输出不可变树。选择纯函数：拆分/折叠/绑定是树操作，独立测试成本低，组件只负责渲染与事件。替代方案是把布局放进 reducer，仍可用纯函数实现，但当前操作数量不足以引入 reducer 仪式。

### 2. 拆分先创建 Session，成功后再改布局树

拆分流程：读取焦点窗格的 Session 作为 Shell/目录模板 → 调用既有 `createSession` 创建新 Session → 成功后在焦点叶子处替换为 split 节点（原叶子 + 新叶子）。失败时不修改树并显示错误。选择“先创建后改树”：避免出现空窗格或需要回滚树；Session 创建本身已有错误反馈。替代方案是先改树再异步填充，失败时折叠，交互更复杂。

### 3. 方向焦点使用窗格 DOM 矩形计算，而不是树顺序

`useWorkspaceLayout` 维护 `focusedPaneId`；方向键处理时读取所有叶子窗格的 `getBoundingClientRect()`，按中心点相对方向与距离选择最近窗格。选择几何计算：左右/上下拆分的视觉顺序与树遍历顺序不一定一致（嵌套拆分时尤甚），矩形比较符合用户预期。替代方案是按树的前序/后序移动，嵌套布局下会出现“按右键跳到下方”的错觉。

### 4. 窗格与终端实例按 Session 键控，焦点只切换 CSS 与输入目标

每个叶子渲染一个 `TerminalPane`，其中 `TerminalView` 以 `sessionId` 为 `key`；同一 Session 在布局中移动或重新绑定时复用其输出历史。焦点窗格通过 `data-focused` 与样式表达，终端输入由 xterm 自身焦点决定；点击窗格时调用 `terminal.focus()`。选择不重建终端：分屏与焦点变化不应清空 scrollback 或重新订阅输出。替代方案是每个窗格常驻一个 xterm 并切换可见性，内存开销随窗格数增长，且与现有单活动终端模型冲突。

### 5. 分隔条使用指针事件 + 比例约束，键盘等价操作

分隔条为 `role="separator"` 的可聚焦元素；指针拖拽时根据容器尺寸计算新 `ratio`，限制在 0.2–0.8；`ArrowLeft/Right`（水平）或 `ArrowUp/Down`（垂直）按固定步长调整。释放或键盘调整后调用 `requestAnimationFrame` 让 `FitAddon` 重新适配。选择比例而非像素：窗口缩放时布局保持相对比例。替代方案是固定像素宽度，窗口变化时容易越界。

### 6. 关闭窗格复用 Session 关闭路径，标签绑定不关闭 Session

关闭窗格调用与标签关闭相同的 `closeSession` 流程（含运行中确认），成功后从树中移除叶子并把父 split 替换为兄弟节点。标签选择：若目标 Session 已在某叶子中，聚焦该叶子；否则把焦点叶子的 `sessionId` 替换为目标 Session，原 Session 保持运行并留在标签列表。选择“视口”语义：窗格是显示位置，不是 Session 所有者；关闭窗格才是显式终止。替代方案是标签切换即关闭原 Session，会造成意外数据丢失。

### 7. 布局工具栏与快捷键

焦点窗格工具栏提供“向右拆分”“向下拆分”“关闭窗格”按钮；快捷键使用 `Ctrl/Cmd+Shift+D`（向右）与 `Ctrl/Cmd+Shift+E`（向下），关闭窗格复用 `Ctrl/Cmd+W` 的确认流程。命令面板接入在 `add-command-palette` 之后补充，不在本 change 引入跨 change 依赖。

## Risks / Trade-offs

- [嵌套拆分下方向焦点可能不符合直觉] → 使用矩形中心与方向过滤；测试覆盖左右/上下/嵌套三种布局。
- [窗格数量增长导致终端实例与内存增加] → 受既有 20 Session 上限约束；每个窗格只挂载一个 xterm；文档提示资源影响。
- [拖拽分隔条触发布局抖动] → 比例约束 + rAF 合并 fit；指针释放后只适配一次。
- [标签切换替换焦点窗格绑定，用户可能以为原 Session 被关闭] → 原 Session 保留在标签列表并有运行状态；文档说明“窗格是视口”。
- [关闭窗格与关闭标签的确认语义不一致] → 复用同一 `closeSession` 与确认对话框；测试覆盖两入口。
- [无持久化导致重启后布局丢失] → 规格明确不持久化；后续如需持久化，另立 change 并更新 `CONTEXT.md` 边界。

## Migration Plan

无数据迁移。分屏为新增布局层，默认单窗格行为与当前一致；不改变 Session 或设置格式。回滚为移除布局树与窗格组件，恢复单终端视图，不影响运行中的 Session。安全停止条件：若窗格焦点或输入路由导致错写 Session，立即回退到单窗格并停止发布。

## Open Questions

（无）
