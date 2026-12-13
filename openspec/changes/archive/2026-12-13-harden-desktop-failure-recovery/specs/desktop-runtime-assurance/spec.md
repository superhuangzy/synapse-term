## ADDED Requirements

### Requirement: Bounded Application Exit

应用退出 MUST 在有限时间内完成。Main MUST 等待更新清理、Session/PTY 关闭与 MCP 端点停止，但等待 MUST 有固定上限；达到上限后 MUST 记录未完成的清理项并继续退出，不得无限挂起。退出流程 MUST NOT 因单个清理环节抛错或永不 settle 而阻止进程结束。

#### Scenario: Cleanup completes normally

- **WHEN** 用户退出应用且所有清理环节在时限内完成
- **THEN** 应用 MUST 正常退出，Session 与 MCP 端点 MUST 被停止

#### Scenario: Cleanup hangs

- **WHEN** 某个清理环节在固定时限内没有完成
- **THEN** 应用 MUST 记录未完成项并在时限到达后退出，不得让进程或安装程序永久等待

#### Scenario: Cleanup rejects

- **WHEN** 某个清理环节抛错
- **THEN** 其余清理 MUST 继续执行，错误 MUST 被记录，应用 MUST 仍能退出
