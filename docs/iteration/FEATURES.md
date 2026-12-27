# 已交付能力

## REQ-001 · 搜索并区分同名 Session

用户体验与可访问性。按 `Ctrl/Cmd+Shift+O`，输入名称、类型、状态、完整 ID 或至少 4 位的 ID 片段。通过同名项的后缀核对目标，按 Enter 切换。[工作区指南](../guides/terminal-workspace.md) · [需求](BACKLOG.md) · [第 1 轮](ROUNDS/round-1.md)

实现 `e6ee989`，补正 `3f01e95`。[组件测试](../../apps/desktop/src/renderer/sessions/all-sessions-popover.test.tsx) · [浏览器验证](../../apps/desktop/e2e/session-quick-switch.spec.ts)
