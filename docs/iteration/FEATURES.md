# 已交付能力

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
