# 已交付能力

## REQ-013 · 调整设置并辨认目标标签

进入「设置 → 外观」核对实际字号、字体、光标和配色。滚动后仍可切换分类或返回工作区。回到原窗格后，用终端类型和 ID 后缀辨认同名标签，箭头按整项滚动。1280×720 默认浏览器完整可见的标签由 3 个增至 5 个。[桌面设置](../evidence/round-14-appearance.png) · [窄窗](../evidence/round-14-appearance-360.png) · [同名标签](../evidence/round-14-tabs-5.png)

设置 `bee1a7f`、标签 `04a1ace`、[失败恢复与缩放预览](P5-14.md) `5a1d04d`、更新操作 `22dde91`。[设置布局](../../apps/desktop/e2e/settings-layout.spec.ts) · [滚动与同名目标](../../apps/desktop/e2e/session-tabs.spec.ts) · [真实 PTY](../../apps/desktop/e2e/electron-session-overview.spec.ts) · [归档](../../openspec/changes/archive/2026-12-30-refine-settings-and-session-tabs/tasks.md) · [第 14 轮](ROUNDS/round-14.md)

## REQ-012 · 按清单关闭多个 Session

打开会话总览，点「多选」，跨筛选勾选目标。按「关闭已选」后先核对名称、ID、状态和 Sharing，再统一确认。失败时保留未完成项，重新确认后再试。所有批量操作均排除打开确认后新增或重启的 Session。[确认清单](../evidence/round-13-selected.png) · [窄窗键盘滚动](../evidence/round-13-list-360.png)

实现 `fd11271`，修复 [FIX-021](P5-13.md)，统一提交 `11d422a`。三项要求九个场景、五项任务[已归档](../../openspec/changes/archive/2026-12-30-close-selected-sessions/tasks.md)。[20 项浏览器流程](../../apps/desktop/e2e/session-selection.spec.ts) · [真实 PTY](../../apps/desktop/e2e/electron-session-selection.spec.ts) · [第 13 轮](ROUNDS/round-13.md)

## REQ-011 · 持续观察并处理多个 Session

从「全部会话」选择「打开会话总览」，组合新输出、Sharing、运行中或已结束条件和原有查询，核对名称与 ID 后切换，列表继续保留。行尾菜单复用重命名、Sharing、并排和关闭。总览默认关闭，窄窗在终端上方内部滚动，关闭恢复空间，重开清空条件。[工作区指南](../guides/terminal-workspace.md#持续查看会话总览) · [浅色窄窗](../evidence/round-12-light360-session-overview.png) · [深色宽窗](../evidence/round-12-dark1280-session-overview.png)

实现 `30ed551`，共同展示重构 `27fafc1`，三项要求、12 场景及四任务[已归档](../../openspec/changes/archive/2026-12-30-add-session-overview/tasks.md)。单测 852/6、完整浏览器集合分进程 102/6、真实 Linux Electron 双同名 Node PTY 1/0。Windows/macOS 正式平台验收与既有 Shell 发现限制保留。[浏览器流程](../../apps/desktop/e2e/session-overview.spec.ts) · [真实 PTY](../../apps/desktop/e2e/electron-session-overview.spec.ts) · [独立复核](P5-12.md) · [第 12 轮](ROUNDS/round-12.md)

## REQ-001 · 搜索并区分同名 Session

用户体验与可访问性。按 `Ctrl/Cmd+Shift+O`，输入名称、类型、状态、完整 ID 或至少 4 位的 ID 片段。通过同名项的后缀核对目标，按 Enter 切换。[工作区指南](../guides/terminal-workspace.md) · [需求](BACKLOG.md) · [第 1 轮](ROUNDS/round-1.md)

实现 `e6ee989`，补正 `3f01e95`。[组件测试](../../apps/desktop/src/renderer/sessions/all-sessions-popover.test.tsx) · [浏览器验证](../../apps/desktop/e2e/session-quick-switch.spec.ts)

## REQ-002 · 键盘辨认同名共享目标

可访问性。在设置 → MCP 服务 → 已共享 Session 中，按 Tab 通过按钮的会话名和 ID 后缀核对同名目标，按 Enter 逐项撤销。等待中防连点，失败后可重试。[首次共享](../getting-started/share-a-session.md) · [需求](BACKLOG.md) · [第 2 轮](ROUNDS/round-2.md)

实现 `521c285`，补正 `85465e5`。[设置测试](../../apps/desktop/src/renderer/settings/settings-feedback.test.tsx) · [浏览器验证](../../apps/desktop/e2e/mcp-access.spec.ts)

第 3 轮补正 [FIX-006](P5-3.md)。共享后改名，再进入设置可按当前名称撤销；同名时按 ID 后缀区分。

第 4 轮补正 [FIX-007、FIX-008](P5-4.md)。在「全部会话」按住 Escape 取消或按住 Enter 选择时，后续重复事件不会传给终端。

## REQ-003 · 在固定入口发现隐藏会话的新输出

工作区「全部会话」右上角的圆点表示有隐藏会话收到新输出。悬停或读取按钮说明可获知涉及的会话数。浏览、筛选及取消保留标记，显示或移除目标后仅清除该项。[工作区指南](../guides/terminal-workspace.md) · [需求](BACKLOG.md) · [第 5 轮](ROUNDS/round-5.md)

实现 `ffa62dd`，补测 `53c31a4`，合并同形圆点样式 `e310e98`。[按键回归](../../apps/desktop/src/renderer/workspace/workspace-keyboard.test.tsx) · [关闭与重载](../../apps/desktop/src/renderer/workspace-dialogs.test.tsx) · [浏览器验证](../../apps/desktop/e2e/session-quick-switch.spec.ts)

## REQ-004 · 从首次状态查询找到可用的执行前提

外部客户端根据 `synapse_status` 与工具说明先调用 `synapse_observe` 核对当前输出，再将 `executionContextId` 原样传入 `expectedContextId`，随后选择普通执行或交互启动。Share Text 与连接指南均说明首次只读核对止于观察，`not_ready` 不会由重复查询触发 Probe。[连接指南](../guides/connect-external-client.md) · [工具参考](../reference/mcp-tools.md) · [需求与归档设计](BACKLOG.md)

实现 `06fd526`，P5 `f6c245d`，规格归档与同步 `3abdeca`。[运行时回归](../../packages/mcp-runtime/src/mcp/mcp-tools.test.ts) · [Share Text 回归](../../apps/desktop/src/renderer/mcp/share-text.test.ts) · [第 6 轮](ROUNDS/round-6.md)

## REQ-005 · 在分屏折叠后继续操作补位窗格

关闭当前窗格或收起空窗格后，在填补该区域的窗格继续输入。多层分屏先选左侧或上方，按方向快捷键可改选。仍有其他可见会话且接管区域为空时，焦点落到「收起空窗格」。[工作区指南](../guides/terminal-workspace.md) · [第 7 轮](ROUNDS/round-7.md)

实现 `025109d`，按键与弹层修复 `e74ca58`。[浏览器回归](../../apps/desktop/e2e/workspace-geometry.spec.ts) · [真实终端](../../apps/desktop/e2e/electron-split-pane.spec.ts) · [审批与确认](../../apps/desktop/src/renderer/workspace-dialogs.test.tsx)

## REQ-006、REQ-007 · 从空窗格选回会话

关闭唯一可见窗格后，隐藏会话继续运行，选回会话前普通按键不会写入终端。使用「下一个会话」或「上一个会话」按标签顺序选回首项或末项，只有一个可选项时两个方向都能选中。快捷键和命令面板行为一致。[快捷键](../reference/shortcuts.md) · [第 8 轮](ROUNDS/round-8.md)

实现 `f48b4cf`，关闭、焦点与命令修复 `80e9ed4`、`bc505ab`。[首键验证](../../apps/desktop/e2e/workspace-geometry.spec.ts) · [命令选择与执行](../../apps/desktop/e2e/command-palette.spec.ts) · [查找与归焦](../../apps/desktop/src/renderer/app.test.tsx)

## REQ-008 · 看清命令选择和执行条件

按方向键浏览时，轮廓标出当前命令。禁用项会显示原因，只有可执行时底部才提示「Enter 执行」。自定义配色下搜索框与空结果使用对应背景的可读文字色。[快捷键](../reference/shortcuts.md) · [第 9 轮](ROUNDS/round-9.md)

面板 `9070aa7`，配色 `d5aa3e5`，聚焦整理 `5b74f6a`。[可用性与键盘](../../apps/desktop/src/renderer/workspace/command-palette.test.tsx) · [浅深色、窄窗与自定义配色](../../apps/desktop/e2e/visual-controls.spec.ts)

## REQ-009 · 取消命令面板后继续输入

按 Esc、再次按打开快捷键或点击遮罩，工作区回到活动终端或当前空窗格，设置页回到原控件并保留选区。失效控件回退到当前分类，零会话时可从快速新建继续。[快捷键](../reference/shortcuts.md) · [第 10 轮](ROUNDS/round-10.md)

焦点恢复和审批优先级 `114f96a`，Windows 首段输出前关闭 `1487a22`。[取消、选区与审批](../../apps/desktop/e2e/command-palette.spec.ts) · [真实 PTY 关闭](../../apps/desktop/e2e/electron-split-pane.spec.ts)

## REQ-010 · 按本地退出码辨认已结束的终端

标签、全部会话与终态提示显示本地已确认的非零退出码。输入「退出码 7」可筛选目标，`failed` 与「失败」仍可查询。包含匹配会同时命中 70，选择前可用名称与 ID 后缀核对。重命名、关窗重开保留原项的退出码，重新启动成功后只替换目标，失败保留原项与当前窗口输出。[工作区指南](../guides/terminal-workspace.md) · [第 11 轮](ROUNDS/round-11.md) · [已归档任务](../../openspec/changes/archive/2026-12-30-show-session-exit-code/tasks.md)

实现 `3b3b6f5`，错误提示关闭后的名称框归焦修复 `ad18a01`。Windows 真实 PTY 的 7、23、正常退出与创建失败对照通过。全量 838 通过、5 跳过，浏览器 90 通过、真实 Electron 5 项另验通过。[摘要与首次退出](../../packages/session-runtime/src/session-runtime.test.ts) · [同名检索](../../apps/desktop/src/renderer/sessions/all-sessions-popover.test.tsx) · [失败后继续重命名](../../apps/desktop/e2e/electron-split-pane.spec.ts)
