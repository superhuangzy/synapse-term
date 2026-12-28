# Spec Delta

## MODIFIED Requirements

### Requirement: Honest External Session Status

`synapse_status` MUST 只检查调用方提供的单个 `sessionId`，不得创建外部 Lease 或写入 PTY。Session 不存在、未 Sharing、PTY 尚未运行、PTY 已退出或 Sharing 已失效时 MUST 返回 `status: expired`；PTY 运行但 current PTY environment 未验证或不完整时 MUST 返回 `status: not_ready`；PTY 运行且 dialect、platform 和 verificationStatus 均已验证时 MUST 返回 `status: ready`。返回值可以包含受限的 `environment` 摘要（仅含 dialect、platform、verificationStatus）、`readinessReason` 和 active transaction 信息，但不得返回 Token、Lease、capability epoch、`executionContextId` 或其他 Session 列表。

#### Scenario: Explain local readiness

- **WHEN** 状态快照提供就绪原因
- **THEN** `readinessReason` MUST 只描述本地 PTY 生命周期、当前环境验证或用户接管事实，不得声称远程主机、SSH 阶段或连接拓扑。

#### Scenario: Recover from an unverified environment

- **WHEN** 输出可用，状态快照因当前环境未经验证或不完整返回未就绪
- **THEN** `not_ready` 的 guidance MUST 明确 status 是只读快照，不会触发 Probe。确认已回到 Shell 后，外部客户端先调用 `synapse_observe` 核对当前输出，再请求执行。执行管线在发送用户命令前运行固定明文 Probe。

#### Scenario: Running Session without verified environment

- **WHEN** 外部客户端对已 Sharing 且 PTY running、但 current PTY environment 尚未验证且输出可用的 Session 调用 `synapse_status`
- **THEN** 返回 `status: not_ready`、可重试的 guidance 和未验证的 environment 摘要，不得声称 ready；guidance MUST 告知外部客户端重复调用 status 不会触发 Probe，提示符就绪后先观察再请求执行

#### Scenario: Verified POSIX environment

- **WHEN** 外部客户端对已 Sharing 且 current PTY environment 已验证为 POSIX/unix 的 Session 调用 `synapse_status`
- **THEN** 返回 `status: ready` 和 `environment.dialect: posix`、`environment.platform: unix`，且响应不得包含 `executionContextId`

#### Scenario: Unknown or expired Session status

- **WHEN** 外部客户端使用不存在、未 Sharing 或已退出的 `sessionId` 调用 `synapse_status`
- **THEN** 返回 `status: expired` 和重新 Sharing 指引，且响应不包含其他 Session 的 id、名称、状态或存在性信息

#### Scenario: PTY is not externally shareable

- **WHEN** 外部客户端使用不存在、未 Sharing、正在启动或已退出的 `sessionId` 调用 `synapse_status`
- **THEN** 返回 `status: expired` 和重新 Sharing 指引，且响应不包含其他 Session 的 id、名称、状态或存在性信息

### Requirement: Auditable Share Text

Share Text MUST 只描述一个明确共享的 Session 和连接前提：内嵌 MCP Server、MCP 服务中配置 `Authorization: Bearer <Token>` 请求头、工具使用顺序、用户命令按原文发送、current PTY environment 以运行时 Probe/status 为准，以及 Probe 可能被目标 Shell、SSH 或远程服务器记录。Share Text MUST NOT 包含真实 Token、Token URL、其他 Session 列表、过时启动 Shell 作为当前事实，或要求外部客户端添加隐式翻译、编码和 wrapper。Session Alias 等用户可编辑字段写入 Share Text 前 MUST 被限制为单行安全文本。

#### Scenario: Observe before the first execution or after a conflict

- **WHEN** 外部客户端按共享文本准备首次执行或处理上下文冲突
- **THEN** 首次使用 `synapse_execute` 或 `synapse_start_interactive` 前，外部客户端 MUST 先调用 `synapse_observe` 核对当前输出，并将 `executionContextId` 原样作为 `expectedContextId` 传入。上下文冲突后 MUST 使用 `synapse_observe`（必要时 `tail: true`）重新核对内容和 ID，再决定是否提交。

#### Scenario: Guide the client past a not-ready status

- **WHEN** 外部客户端按共享文本检查状态，发现输出可用但当前环境尚未就绪
- **THEN** Share Text MUST 提示外部客户端避免循环查询 `synapse_status`。用户完成当前交互、Shell 提示符稳定后，先观察再决定是否请求执行，由 Synapse Term 在执行前运行 Probe。收到 `SESSION_NOT_READY` 或执行上下文冲突时停止盲目重试。

#### Scenario: Share Text establishes an execution context

- **WHEN** 外部客户端读取新生成的 Share Text
- **THEN** 文本 MUST 按顺序指导其先调用 `synapse_status`，再调用 `synapse_observe` 获取当前输出和 `executionContextId`，之后才介绍带 `expectedContextId` 的普通执行与交互启动。首次只读核对止于观察。

#### Scenario: Share Text after a PowerShell-to-macOS SSH hop

- **WHEN** 用户从启动提示为 PowerShell 的 Session 进入 macOS zsh 后生成 Share Text
- **THEN** Share Text MUST 将启动提示标记为仅供参考或完全省略，并要求外部客户端以当前 PTY environment 为准，不得指导其发送 PowerShell 命令

#### Scenario: Share Text never contains credentials

- **WHEN** 用户生成并复制 Share Text
- **THEN** 文本可以包含 `<Token>` 的配置位置说明，但不得包含当前真实 Token，且不得把 Token 放入 `sessionId`、URL 或 command

#### Scenario: Share Text gives a recoverable workflow

- **WHEN** 外部客户端按照 Share Text 操作
- **THEN** 文本列出该 Session 的八个 `synapse_*` 工具，指导其先 status、再 observe、再带执行上下文 ID 执行，使用返回的 transactionId 调用 `synapse_wait`，并在 `SESSION_NOT_READY`、`SHELL_MISMATCH`、`SESSION_EXPIRED`、`EXECUTION_CONTEXT_REQUIRED` 或 `EXECUTION_CONTEXT_STALE` 时按错误指引停止盲目重试

## ADDED Requirements

### Requirement: First execution guidance in status tools

`synapse_status` 的工具说明 MUST 说明首次请求执行所需的观察步骤与提交参数。输出可用且当前环境未验证或不完整时，`not_ready` 的恢复指引 MUST 提供同样的说明。

#### Scenario: Follow one entry point without Share Text

- **WHEN** 外部客户端只看到工具说明，或只收到输出可用时因环境未验证或不完整返回的状态指引
- **THEN** 两处均先指向 `synapse_observe` 核对当前输出，再说明如何将返回的执行上下文 ID 原样作为 `expectedContextId` 传给 `synapse_execute` 或 `synapse_start_interactive`
- **AND** 工具说明和指引均强调状态查询只读、不会触发 Probe，提醒避免循环查询。只读核对止于观察，状态响应不提供执行上下文 ID。
