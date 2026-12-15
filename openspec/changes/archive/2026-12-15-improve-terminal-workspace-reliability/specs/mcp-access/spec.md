# Spec Delta

## ADDED Requirements

### Requirement: Actionable missing execution precondition

内嵌 MCP Server MUST 在实际工具调用入口保留执行上下文必填约束，同时对缺失的执行前提给出稳定错误与重新观察指引，不得写入用户命令。

#### Scenario: Required execution context omitted at the transport boundary

- **WHEN** 外部客户端在其他参数有效时调用 `synapse_execute` 或 `synapse_start_interactive`，未携带 `expectedContextId`
- **THEN** 真实工具响应以 `EXECUTION_CONTEXT_REQUIRED` 开头，说明先调用 `synapse_observe`，不创建可操作事务或发出命令，工具描述仍标记字段必填

### Requirement: Request cancellation during approval

在同一连接内，明确取消某次尚未写入的调用 MUST 只撤回该请求的待决审批、未使用授权和相应的等待资源。审批或诊断等待结束后及实际写入前 MUST 重新核对取消结果，不得把等待取消描述为已中断进程。

#### Scenario: Cancel a pending call without disconnecting

- **WHEN** 同一调用方在两个已共享 Session 上依次发起需要审批的调用，首项仍在等待时仅取消首项
- **THEN** 首项审批卡片立即撤回，旧批准无效，首项不写入，第二项立即可裁决且连接保持可用

#### Scenario: Stop waiting without stopping work

- **WHEN** 调用方只取消一次 `synapse_wait`
- **THEN** 该次等待结束，原事务与其他等待不受影响，不自动中断、重放或重新提交命令

#### Scenario: Cancel transactional input before delivery

- **WHEN** 已有交互事务的 `synapse_input` 在提交前或已入队但尚未写入时被取消
- **THEN** 本次输入不写入 PTY，也不消耗原事务的输入授权。原事务继续运行，新的有效请求仍可使用这份授权

#### Scenario: Cancel transactional input after delivery

- **WHEN** 后端已接收本次事务内输入，随后调用方取消请求或使用相同 `inputRequestId` 和相同内容再次查询
- **THEN** 保留本次输入的实际结果，授权只扣减一次，不重复写入，不因取消而中断原事务

#### Scenario: Cancel a finish or interrupt request before delivery

- **WHEN** 外部客户端在提交前或入队后尚未交付时，取消交互事务的 `synapse_finish_interactive` 或任一活动事务的 `synapse_interrupt`
- **THEN** 终端不会收到本次完成探针或中断信号，原事务继续运行，仍能接受后续有效操作

#### Scenario: Cancel a finish or interrupt request after delivery

- **WHEN** 终端后端已接收完成探针或中断信号，随后外部客户端取消请求
- **THEN** 事务仍按实际执行结果处理，不重复提交操作。用户在本地主动中断终端的行为保持不变

### Requirement: Consistent caller ownership at the desktop endpoint

桌面内嵌端点 MUST 对每个连接使用一致的调用方身份处理工具调用和断开清理，保持不同连接的审批、事务和等待相互隔离。

#### Scenario: Two local clients disconnect independently

- **WHEN** 两条独立连接分别存在待处理调用，随后第一条连接关闭
- **THEN** 第一条连接所属的待决请求和资源按断连规则清理，第二条连接的合法操作仍可继续，重新连接须建立新的观察前提
