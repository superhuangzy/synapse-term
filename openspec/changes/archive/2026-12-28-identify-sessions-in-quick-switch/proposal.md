# Proposal

## Why

REQ-001 的复现中，两个同名同类型的 Session 在「全部会话」中显示和读出的内容都相同。用户手头的 Session ID 或列表显示的中文状态也无法用于定位，往往需要逐个切换核对。

## What Changes

- 在「全部会话」内，为同名项显示可区分的 ID 后缀，选择和关闭控件都能读出该标识。
- 支持按 Session ID 片段和界面上的 PTY 状态文字查找，保留按名称、类型、原始状态值检索和原有键盘操作。
- 限定在本机当前摘要内，搜索、浏览与取消均不触发终端输入、Sharing 或剪贴板操作。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `desktop-terminal`：补充「全部会话」的筛选条件、同名项的视觉与无障碍辨认要求。

## Impact

涉及 `apps/desktop` 的 Renderer 弹层、样式、同目录组件测试及工作区 E2E，更新终端工作区指南和测试矩阵。现有 Session 摘要满足需求，复用原选择与关闭入口。范围止于弹层，沿用受限 preload、IPC 契约和依赖。
