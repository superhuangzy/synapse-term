# Proposal

## Why

REQ-010。两个同名 PowerShell 分别执行 `exit 7` 和 `exit 23`，用户在「全部会话」只看到两条「终端启动失败」。重新打开窗口后旧输出已释放，凭退出码辨认目标的线索也随之丢失。

## What Changes

- 在状态说明、全部会话和终态横幅显示有依据的本地非零退出码，区分创建请求失败和 PTY 退出。
- 用户可输入「退出码 7」查找同名项，继续按 `failed` 或「失败」检索。选中后可查看窗口保留的输出，再主动重新启动或关闭。
- 同一应用进程仍持有该项时，重命名、重开窗口可继续查看退出信息。新 Session 有独立状态。

## Capabilities

### New Capabilities

### Modified Capabilities

- `desktop-terminal`：补全 Terminal Failure States 的非零退出场景、显示与检索规则。现行退出场景只列 `exited`、`interrupted`，查看场景和实际运行时还使用 `failed`。明确允许这个终态，保留失败状态点及原值检索。

## Impact

- terminal-service 保存首次退出事实，session-runtime 通过本地 SessionSummary 的可选字段提供数值。沿用现有 preload 白名单和摘要通道，Renderer 统一展示。Sharing 按原有终态规则撤销。
- 同步架构、终端工作区、故障排查及开发验证矩阵。验证摘要通知与列表、同名键盘筛选、退出与创建失败、重新启动、真实 Windows 窗口重开和窄窗布局。
