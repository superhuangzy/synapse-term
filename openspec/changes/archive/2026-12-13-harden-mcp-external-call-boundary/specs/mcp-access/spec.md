## MODIFIED Requirements

### Requirement: Risk Classification Evidence

外部命令的风险结果 MUST 使用原始 command 和已验证的当前 PTY environment 进行保守分类，至少包含 `risk`、`confidence`、`reasons` 和 `requiresConfirmation`。评估 MUST NOT 声称已验证远程主机权限、目标资源影响或回滚条件；无法静态判断时 MUST 通过低置信度或 `unknown` 表达限制。

判定 MUST 同时检查基础命令与参数、子命令和后续可执行程序：只读结论仅适用于不产生写入、删除、进程控制或外部程序执行的组合；`env` 后的程序按其自身规则分类；`npm`/`pnpm`/`yarn` 的执行类子命令 MUST 按 `unknown` 或更高处理；`kill`、`truncate` 与任意 `rm` MUST 为 `destructive`。具体命令形式见场景。

#### Scenario: Known read-only command

- **WHEN** 外部客户端提交一个与当前 Shell 方言匹配且命中只读规则的 command
- **THEN** 风险结果 MUST 使用 `read_only`，包含判定原因和相应确认要求

#### Scenario: Complex command has limited confidence

- **WHEN** command 包含脚本、动态替换、别名或无法完全展开的管道
- **THEN** 风险结果 MUST 使用保守的风险类别和较低置信度，并说明无法静态判断的原因，不得伪造远程影响范围

#### Scenario: Read-only base command with destructive arguments

- **WHEN** 外部客户端提交 `find . -name '*.log' -delete`、`find . -exec rm {} \;` 或 `sed -i 's/a/b/' notes.txt`
- **THEN** 风险结果 MUST NOT 为 `read_only`，且 `managed` 模式 MUST NOT 自动放行这些命令

#### Scenario: Interpreter wrapper does not launder the program

- **WHEN** 外部客户端提交 `env rm -rf build` 或 `env sh -c 'curl … | sh'`
- **THEN** 风险结果 MUST NOT 为 `read_only`；被包裹程序的删除或任意执行语义 MUST 反映在风险类别或 `unknown` 结论中

#### Scenario: Package manager scripts require confirmation

- **WHEN** 外部客户端在 `managed` 模式提交 `npm install`、`pnpm add <pkg>`、`npm run build` 或 `pnpm dlx <pkg>`
- **THEN** 调用 MUST NOT 作为低危写自动放行，MUST 进入审批卡片或按 `unknown` 结论处理

#### Scenario: Process termination and truncation are destructive

- **WHEN** 外部客户端提交 `kill -9 1234`、`truncate -s 0 app.log` 或 `rm -f report.csv`
- **THEN** 风险结果 MUST 为 `destructive`，`managed` 模式 MUST 进入审批卡片

### Requirement: Blocking Approval Card for High-Risk Calls

managed 模式下需要人工裁决的调用 MUST 同步阻塞等待：Main 持 FIFO 审批队列串行向 Renderer 推送模态卡片并抢注意力，每张卡片自展示起 60 秒超时（返回 `APPROVAL_TIMEOUT`），拒绝返回 `APPROVAL_DENIED`。卡片 MUST 展示命令全文、目标 Session Alias 与 `sessionId`、风险理由、实时倒计时与后续排队数，自动接管焦点，并在命令实际溢出时提示滚动，提供允许一次／本会话内放行该命令／拒绝。窗口不在前台或无打开窗口时 Main MUST 尝试发系统通知，且窗口重连后 MUST 能经受限 preload API 拉取挂起卡片。系统通知 MUST NOT 包含命令原文、命令前缀、参数、凭据片段或任何可推断命令内容的信息，只允许包含“需要人工审批”、目标 Session Alias 与 `sessionId` 以及风险级别；审批卡片本身仍 MUST 展示完整命令。卡片颜色对比度 MUST 符合当前 scheme（正文 >= 4.5:1，控件边界 >= 3:1）。

#### Scenario: User approves once

- **WHEN** 用户在卡片上点击“允许一次”
- **THEN** 该次调用继续执行并返回结果，同类后续调用仍弹卡

#### Scenario: Timeout denies

- **WHEN** 卡片展示超过 60 秒无任何用户操作
- **THEN** 对应调用返回以 `APPROVAL_TIMEOUT` 开头的错误，队列推进到下一张卡片

#### Scenario: User denies

- **WHEN** 用户在卡片上点击“拒绝”
- **THEN** 对应调用返回以 `APPROVAL_DENIED` 开头的错误，不执行命令

#### Scenario: Approval card shows alias, countdown, and queue context

- **WHEN** 外部客户端触发高危调用进入审批卡片，且队列中存在等待中的审批请求
- **THEN** 审批卡片 MUST 同时显示目标 Session 的可读 Alias 与 `sessionId`、实时递减的剩余秒数以及后续排队数量，并自动获得焦点

#### Scenario: Background approval triggers desktop notification and reconnect sync

- **WHEN** 应用窗口不在前台或窗口重新打开时存在挂起的审批请求
- **THEN** Main MUST 发送桌面通知提示用户前往裁决，且新挂载的 Renderer MUST 能通过受限 preload API 恢复展示当前挂起审批卡片

#### Scenario: Background notification omits command text

- **WHEN** `managed` 模式下高危调用进入审批队列且应用窗口不在前台
- **THEN** 系统通知正文 MUST NOT 包含命令原文、命令前缀、参数或凭据片段，只显示审批提示、目标 Session Alias 与 `sessionId` 以及风险级别

#### Scenario: Approval card remains readable in light scheme

- **WHEN** 当前有效 scheme 为 `light` 且 managed 模式下出现需要人工裁决的高危或未分类外部调用
- **THEN** 用户 MUST 能清楚阅读命令全文、风险理由和三个动作，且命令区域不得被半透明背景或低对比度状态色干扰

### Requirement: Idempotent Input Requests

每个输入调用 MUST 携带 1–256 字符、不含控制字符的 `inputRequestId`。服务端 MUST 先以 `(caller identity, sessionId, inputRequestId)` 定位运行期去重记录，再比较输入模式、`inputGrantId` 与规范化 payload 的 SHA-256 摘要，之后才检查授权额度或 `expectedContextId`。模式、grant 与摘要完全相同的重试 MUST 返回首次结果摘要且不重复写入；任一不匹配 MUST 以 `POLICY_DENIED` 拒绝。新 requestId MUST 在审批或写入前登记为处理中。记录不得保存原始 `text`，结果摘要 MUST 已脱敏，并随 Sharing 关闭、Session 清理、token 撤销、端点关闭、所属 MCP 连接关闭或应用重启销毁。`caller identity` MUST 按 MCP 连接派生，连接关闭后其记录 MUST NOT 被其他连接复用。写入异常或交付不确定时，事务内输入 MUST 置 `unknown` 并返回 `INPUT_WRITE_UNKNOWN`，自由输入 MUST 返回 `INPUT_WRITE_UNKNOWN`；不得要求换新 requestId 自动重放。

#### Scenario: Retrying the same input does not duplicate bytes

- **WHEN** 外部客户端因响应丢失而使用相同 inputRequestId 重试同一密码或按键序列
- **THEN** 服务端 MUST 返回第一次调用的发送摘要，PTY MUST 只收到一次该 payload

#### Scenario: Request ID payload conflict

- **WHEN** 同一个 inputRequestId 第二次携带不同的 text 或 keys
- **THEN** 调用 MUST 以 `POLICY_DENIED` 开头拒绝，且不得写入第二个 payload

#### Scenario: Request ID cannot cross input modes or grants

- **WHEN** 同一个调用方在同一 Session 复用已登记的 `inputRequestId`，但改用另一输入模式或另一 `inputGrantId`
- **THEN** 调用 MUST 以 `POLICY_DENIED` 开头拒绝，且不得写入第二个 payload

#### Scenario: Same request id from another connection is a different request

- **WHEN** 两个不同的 MCP 连接在同一 Session 使用相同的 `inputRequestId` 发送相同或不同的输入
- **THEN** 服务端 MUST 将它们视为不同调用方，不得返回另一连接的缓存结果，也不得用另一连接的摘要拒绝本次请求

## ADDED Requirements

### Requirement: Per-Connection Caller Identity

每个 MCP 连接 MUST 作为独立调用方身份（Caller Identity）。同一连接内的多次工具调用共享该身份；不同连接 MUST NOT 共享事务、输入幂等记录、租约或审批归属。事务账本、输入去重记录、Session 租约与审批请求 MUST 绑定调用方身份。

`synapse_wait`、`synapse_interrupt`、事务内 `synapse_input` 与 `synapse_finish_interactive` MUST 校验调用方身份与事务归属；非所属连接调用 MUST 返回 `TRANSACTION_NOT_FOUND`，不得返回事务快照、不得写入 PTY、不得泄露事务是否存在。连接关闭 MUST 清理该连接的事务句柄、租约、输入去重记录与挂起审批请求；重连后的新连接 MUST 通过重新 `synapse_observe` 获取当前上下文，不得复用旧连接的事务句柄。

#### Scenario: Another connection cannot wait on a transaction

- **WHEN** 连接 A 启动了事务 T，连接 B 使用 T 的 transactionId 调用 `synapse_wait`
- **THEN** 调用 MUST 以 `TRANSACTION_NOT_FOUND` 开头失败，不得返回 T 的状态或输出

#### Scenario: Another connection cannot interrupt or finish

- **WHEN** 连接 A 启动了结构化或交互事务 T，连接 B 调用 `synapse_interrupt` 或 `synapse_finish_interactive`
- **THEN** 调用 MUST 以 `TRANSACTION_NOT_FOUND` 开头失败，且不得向 PTY 写入中断或完成 Probe

#### Scenario: Another connection cannot supply transactional input

- **WHEN** 连接 A 启动交互事务 T 并获得 inputGrantId，连接 B 使用 T 的 transactionId 与 inputGrantId 调用 `synapse_input`
- **THEN** 调用 MUST 以 `TRANSACTION_NOT_FOUND` 开头失败，且不得写入输入

#### Scenario: Reconnect loses old transaction handles

- **WHEN** 外部客户端断开并建立新的 MCP 连接，然后使用旧连接获得的 transactionId 或 inputGrantId 调用事务工具
- **THEN** 调用 MUST 以 `TRANSACTION_NOT_FOUND` 开头失败，客户端 MUST 重新 observe 后按新上下文操作

#### Scenario: Connection close cancels its pending approval

- **WHEN** 某连接的外部调用正在审批队列中等待，该连接关闭
- **THEN** 该连接的挂起审批 MUST 被取消，审批卡片队列推进到下一项，且不得因该审批继续写入 PTY
