# Proposal

## Why

REQ-003 的 420×640 窗口复现中，第 20 个 Session 收到新输出时，标签和列表中的标记同时落在可视区域之外。监看多个任务的用户需要反复滚动才能判断是否有新输出。

## What Changes

- 在固定的「全部会话」按钮上显示新输出提示。悬停和辅助技术可获知有新输出的隐藏会话数。
- 保留原总数和逐项提示，沿用原查看及移除规则。浏览和取消期间继续显示提示。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `desktop-terminal` 的隐藏会话新输出提示增加固定入口汇总。

## Impact

涉及桌面 Renderer 的顶栏、端到端测试、终端工作区指南与测试矩阵。复用当前窗口已有的活动标记，数据限于 Renderer。核对窄窗、浅深主题、辅助技术描述、键盘与真实终端输出。
