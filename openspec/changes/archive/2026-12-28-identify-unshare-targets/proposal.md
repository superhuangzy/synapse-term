# Proposal

## Why

第 2 轮 REQ-002 在真实 Electron 复现了同名项的撤销歧义。按按钮浏览「设置」的「已共享 Session」时，两项都读作「取消共享 构建日志」。必须移回行内逐字核对 ID 才能判断哪个按钮作用于目标。

## What Changes

- 同名项的「取消共享」按钮在无障碍名称中包含可区分的 Session ID 后缀，能与本行的完整 ID 核对。
- 名称唯一时沿用简短的操作名和会话名。继续使用该行的完整 ID 取消 Sharing。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `settings-workspace`：区分同名 Session 的逐项取消共享操作。

## Impact

涉及 apps/desktop 的设置列表、Renderer 现有后缀计算、组件及浏览器测试、首次共享指南和验证矩阵。沿用现有摘要和受限 IPC。轮初发现的共享时点文案与异步防连点偏差分别按既有契约修复。
