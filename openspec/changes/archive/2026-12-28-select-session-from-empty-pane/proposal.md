# Proposal

## Why

焦点停在空窗格时，保留三个 Session 的用户按 Ctrl+Shift+Tab 会选中第二项，在命令面板选择「上一个会话」却选中第三项。只保留一项时两个入口都无法选回它，用户需要改用数字键、标签或「全部会话」。REQ-007 的实测见仓库 `docs/iteration/ROUNDS/round-8.md`。

## What Changes

- 从空窗格显式切换时，「下一个会话」选首项，「上一个会话」选末项。只有一个目标时两者都选它。
- 命令面板和工作区快捷键按同一顺序选择。已选中唯一一项或列表为空时继续禁用相邻切换命令。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `desktop-terminal`：明确无活动 Session 时双向切换的起点和实际输入目标。
- `command-palette`：根据可切换目标决定两个命令的可用性，执行结果与对应快捷键一致。

## Impact

影响 Desktop Renderer 的会话选择、工作区快捷键和命令面板，以及快捷键参考和测试矩阵。通过命令注册表、工作区入口、浏览器和真实 Electron 验证。沿用既有 Session 摘要、绑定操作和 preload API。

关闭唯一窗格后自动绑定隐藏会话与生效的 Close Pane 约定有冲突。该项按 REQ-006 另行修复。本变更可在多窗格中仅关闭一个 Session 后独立验收。
