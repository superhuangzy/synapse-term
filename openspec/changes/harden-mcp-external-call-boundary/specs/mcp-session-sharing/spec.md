## MODIFIED Requirements

### Requirement: Sanitized External PTY History

对外 PTY 输出历史 MUST 在分页之前完成协议帧隔离、自动 Probe 隔离和输出脱敏。外部客户端 MUST 只收到清理后的文本，不得收到原始 PTY 字节流、OSC 777 控制帧、自动 Probe 原文、未回显的原始按键或 ANSI 屏幕快照。

脱敏 MUST 至少覆盖 PEM 私钥块、`Authorization`/`Proxy-Authorization: Basic`、`sk-`/`sk-ant-`/`xoxb-`/`xoxp-`/`ghp_`/`github_pat_` 令牌、`-p`/`--password` 参数，以及既有 AWS/Bearer/JWT/`key=value` 规则。同一凭据跨输出块或分页边界时 MUST 保持同一脱敏结果，不得因分页或流式切分泄露片段。具体形式见场景。

#### Scenario: Probe and control frames are excluded

- **WHEN** PTY 输出包含用户文本、自动 Probe 回显和 OSC 777 完成帧
- **THEN** 外部历史 MUST 只包含协议隔离后的普通可读文本，Probe 回显和控制帧不得作为分页内容返回

#### Scenario: Secret crosses a page boundary

- **WHEN** 疑似凭据文本跨越内部输出块或外部响应页边界
- **THEN** 系统 MUST 先在连续历史上完成脱敏，再按 `afterCursor` 和 `maxBytes` 分页，不得因分页边界泄露凭据片段

#### Scenario: PEM private key is masked

- **WHEN** 命令输出包含完整或部分的 `-----BEGIN OPENSSH PRIVATE KEY-----` 块
- **THEN** 外部历史 MUST 以 `[REDACTED]` 替换整个私钥块，不得返回任何私钥行

#### Scenario: Basic authorization header is masked

- **WHEN** 命令输出包含 `Authorization: Basic dXNlcjpwYXNz` 或 `Proxy-Authorization: Basic …`
- **THEN** 外部历史 MUST 打码认证值，不得返回 base64 凭据

#### Scenario: Bare provider token is masked

- **WHEN** 命令输出包含 `sk-live-…`、`sk-ant-…`、`xoxb-…` 或 `github_pat_…` 形式的令牌
- **THEN** 外部历史 MUST 打码整个令牌，不得只隐藏前缀

#### Scenario: Password command-line flag is masked

- **WHEN** 命令回显或输出包含 `mysql -p'secret'`、`tool --password secret` 或 `tool --password=secret`
- **THEN** 外部历史 MUST 打码参数值，保留可读的参数名与命令结构
