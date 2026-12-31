# Proposal

## Why

REQ-004 的两次真实 Electron 复现中，外部客户端照 `not_ready` 的指引直接请求执行，普通命令和交互启动都因缺少执行上下文 ID 被拒绝。用户只看到工具说明、状态响应或 Share Text 之一时，也应能找到首次操作所需的观察步骤。

## What Changes

- 在 `synapse_status` 的工具说明和输出可用时未验证环境的恢复指引中写明如何观察当前输出、核对现场和传入上下文，再按任务选择启动入口。
- 让 Share Text 的步骤按实际调用顺序出现。只读核对止于观察，执行前提失效后重新核对。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

- `mcp-session-sharing` 的状态恢复和 Share Text 统一遵循先观察再请求执行的顺序。

## Impact

`mcp-session-sharing` 旧场景要求直接调用执行工具，与 ADR-0018、`mcp-access` 和执行入口的必填参数冲突。调整 `@synapse-term/mcp-runtime` 中的工具说明、状态提示和桌面 Renderer 的 Share Text。通过现有八个工具、SDK、预览与复制、真实 Electron 验证。同步连接指南、工具参考和测试矩阵。
