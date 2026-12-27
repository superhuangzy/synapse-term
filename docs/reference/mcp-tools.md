# MCP 工具参考

内嵌 MCP Server 只提供八个 `synapse_*` 工具。每次调用都必须携带当前 Sharing 提供的 `sessionId`；外部客户端不能枚举或猜测其他 Session。

## 调用前提

- MCP 服务已在桌面端启用，连接使用设置页显示的回环 URL 和 Bearer Token。
- Session 仍处于 Sharing，且 PTY 正在运行。
- 首次执行或交互启动前，先调用 `synapse_observe` 获取 `executionContextId`，把它原样传给 `expectedContextId`。这两个启动工具缺少该字段时返回 `EXECUTION_CONTEXT_REQUIRED`，提示重新观察，不写入命令。
- 结构化命令和交互事务只能在当前 Session 没有其他外部事务时提交。启动成功后，后续工具的 `transactionId` 取自响应中的 `transaction.id`。

## 工具总览

| 工具 | 用途 | 是否写入 PTY |
| --- | --- | --- |
| `synapse_status` | 读取 Session 就绪快照 | 否 |
| `synapse_observe` | 读取 Sharing 边界内的输出历史分页 | 否 |
| `synapse_execute` | 提交带完成 Probe 的结构化命令 | 是 |
| `synapse_wait` | 等待事务快照或终态 | 否 |
| `synapse_interrupt` | 向事务所属 PTY 发送中断 | 是 |
| `synapse_start_interactive` | 启动不附加 Probe 的交互事务 | 是 |
| `synapse_input` | 发送事务内或自由模式的受限输入 | 是 |
| `synapse_finish_interactive` | 在调用方确认回到 Shell 后发送完成 Probe | 是 |

## `synapse_status`

输入：`sessionId`。

返回的主要字段：

- `status`：`ready`、`not_ready` 或 `expired`；
- `environment`：已验证的 `dialect`（`posix`、`powershell`、`unknown`）、`platform`（`unix`、`windows`、`unknown`）和 `verificationStatus`；
- `readinessReason`、`guidance`：只描述本地 PTY environment 就绪事实；
- `activeTransactionId`、`activeTransactionKind`：存在活动外部事务时返回。

这是只读快照，不触发 Probe。`not_ready` 时避免轮询。等 Shell 提示符稳定后调用 `synapse_observe`，核对当前输出。若要执行，把返回的 `executionContextId` 原样作为 `expectedContextId` 传给 `synapse_execute` 或 `synapse_start_interactive`。只读核对到观察为止。

## `synapse_observe`

输入：

- `sessionId`；
- 可选 `afterCursor`：使用上一次响应的 `nextCursor` 从其后读取；
- 可选 `tail: true`：读取最近一页，不能和 `afterCursor` 同时使用；
- 可选 `maxBytes` 限制本页文本的 UTF-8 字节数，取值为 `1` 到 `65536`。服务端只返回完整字符。

返回的主要字段：`output`、`redacted`、`nextCursor`、`hasMore`、`historyTruncated`、`earliestCursor`、`executionContextId`，以及活动事务信息。

读取不会消费历史。`output` 是清理、脱敏后的文本，不含原始 PTY 字节或屏幕快照。省略 `afterCursor` 和 `tail` 时，从当前 Sharing 内最早可读的位置开始。

| 观察结果 | 如何继续 |
| --- | --- |
| `hasMore: true` | 本页已推进游标。把 `nextCursor` 作为下一次的 `afterCursor`。 |
| `POLICY_DENIED` 提示页长不足以容纳首字符，或 `tail: true` 时放不下最后一个字符 | 增大 `maxBytes` 后按原位置再读。`4` 字节足以容纳任一 UTF-8 码点。历史为空时允许返回空页。 |
| `historyTruncated: true` | 请求位置早于保留窗口，更早内容已不可用。返回页从 `earliestCursor` 开始。消费本页后用 `nextCursor` 继续。 |
| `OUTPUT_CURSOR_STALE` | 位置已失效，例如终端重绘改写了已读部分。省略 `afterCursor` 重新观察。只需核对近期内容时可用 `tail: true`。 |

若先读到 `abc` 中的 `ab`，随后终端用退格把末尾的 `c` 改成 `Z`，从 `ab` 后继续只能读到 `Z`，从头读取可见 `abZ`。

## `synapse_execute`

必填字段为 `sessionId`、完整原文 `command` 和 `expectedContextId`。可选 `observationWindowMs` 的范围为 `1` 到 `60000` 毫秒。

该工具适合不需要持续 stdin 的命令。服务会先验证当前 PTY environment、风险和审批，再写入 command，并独立发送完成 Probe。返回包含 `transaction`、`status`、有限即时 `output`、`outputRange`、`nextCursor`、`executionContextId`、`completion`、`retryable` 和 `safeToResubmit` 等字段。

即时输出被截断时，服务保留经过脱敏的开头，用标记代替缺少连续上下文的尾段。需要更多输出时，从事务的起始游标调用 `synapse_observe` 分页读取。历史已经滚出保留窗口时，以 `historyTruncated` 和 `earliestCursor` 为准。

明确会读取 stdin 的命令必须使用 `synapse_start_interactive`。若上下文在 Probe 或审批等待期间变化，command 在写入前失效。

命令写入已发起但 PTY 后端抛错或无法确认交付时返回 `EXECUTION_WRITE_UNKNOWN`，不返回可操作的事务 ID；当前 PTY environment 与 `executionContextId` 立即失效，command 可能已经部分写入或执行，不得自动重试。写入发起之前的失败仍是写入前失败，使用 `EXECUTION_CONTEXT_REQUIRED`、`EXECUTION_CONTEXT_STALE`、`SESSION_NOT_READY` 或 `SESSION_EXPIRED`。

## `synapse_start_interactive`

输入：`sessionId`、完整原文 `command`、`expectedContextId`、`inputGrantMode`（`one_shot` 或 `bounded`）。

该工具只写入 command 和终止回车，不附加完成 Probe。成功返回 `transaction.id`、`inputGrantId`、`inputGrantMode`、`status`、输出窗口和当前上下文信息。

- `one_shot`：一次输入授权；
- `bounded`：有界多次输入授权，最多 256 次、总计 256 KiB，空闲 10 分钟后失效；单次输入仍受 8 KiB 文本、128 个键和 16 KiB payload 限制。

启动写入交付不确定时返回 `INTERACTIVE_START_WRITE_UNKNOWN`，不返回可操作的事务或授权句柄，不得自动重试。

## `synapse_input`

**首次发送输入前**，用 `synapse_observe` 查看本次启动后的输出，等到程序发出输入提示或其他明确的就绪信号。`running` 只表示尚未取得完成证据，命令回显也无法证明程序已准备好接收输入。`synapse_input` 成功表示 PTY 后端接受了写入，不能据此断定程序已读取输入。未看到预期结果时先观察，不要自动重发。

每次调用都必须提供 `sessionId`、调用方生成的 `inputRequestId`，以及 `text` 或 `keys` 至少一个。

两种互斥模式：

| 模式 | 必填字段 | 适用场景 |
| --- | --- | --- |
| 事务内输入 | `transactionId` + `inputGrantId` | 推进当前交互事务的 stdin |
| 自由输入 | `expectedContextId` | 驱动用户已经打开的交互程序或菜单 |

`keys` 只能使用固定 normal-mode 键名：`up`、`down`、`left`、`right`、`enter`、`esc`、`tab`、`backspace`、`delete`、`home`、`end`、`pageup`、`pagedown`、`space`、`f1` 至 `f12`。不接受原始转义序列。

服务只返回发送元数据、有限输出、游标和必要的上下文信息，不回显 `text` 原文。`inputRequestId` 用于同一逻辑输入的网络重试去重；payload、模式或授权 ID 不一致时不能复用该 ID。收到 `INPUT_WRITE_UNKNOWN` 时，也不能通过换一个新 ID 自动重放。自由输入成功后会轮换 `executionContextId`，下一次输入前要重新 observe。

每条连接在每个共享 Session 中最多登记 4096 个不同的 `inputRequestId`。达到上限后，已登记的请求仍可按原参数查询，新请求在写入前返回 `POLICY_DENIED`。请先结束活动事务，再重新连接并观察 Session。不要跨连接重试交付结果不确定的输入。

## `synapse_finish_interactive`

输入：`sessionId`、`transactionId`、最近一次 `synapse_observe` 返回的 `observedCursor`（即 `nextCursor`）。

调用方必须先观察到程序回到 Shell。服务随后独立发送完成 Probe，并返回交互事务终态和完成信息。过早调用可能进入 `unknown`，不会自动重试。

## `synapse_wait`

输入：`sessionId`、`transactionId`，可选 `timeoutMs`（`0` 到 `60000` 毫秒，默认 30 秒）。

单次等待超时会返回当前快照和 `waitTimedOut: true`。外部事务仍可继续等待、观察或中断。等待交互事务时不会自动发送完成探针。

同一 Sharing 内，结构化和交互执行器各保留最近 64 份终态快照，按完成顺序淘汰。旧句柄失效时返回 `TRANSACTION_NOT_FOUND`，活动事务和输入去重记录不受影响。请及时取回结果，不要因为句柄失效就重新执行命令。

## 取消请求与断开连接

- 外部客户端明确取消尚在等待审批的请求时，内嵌 MCP Server 只撤回该请求的审批卡片和未使用的授权。旧裁决不能使该请求继续写入，同一连接的其他请求仍可处理。
- 取消一次 `synapse_wait` 只结束这次等待，原事务和其他等待继续。若要向 PTY 发送中断，使用 `synapse_interrupt`。
- 取消不能撤销已经发起的写入。无法确认命令是否执行时，先重新观察并由用户判断，不要自动重放。
- 连接关闭时，服务清理该连接的事务句柄、租约、输入去重记录与挂起审批。重连后先调用 `synapse_observe`，旧事务句柄不能复用。其他连接不受这次清理影响。

## `synapse_interrupt`

输入：`sessionId`、`transactionId`。

工具向当前事务所属 PTY 发送中断，并返回 `interrupted`、`status`、`kind`、`retryable` 和 `safeToResubmit`（可用时）。它不承诺远程进程或进程组已经终止。

## 事务状态

- `running`：尚未取得可验证完成证据；
- `completed`：已取得完成证据，非零退出码仍属于 completed；
- `interrupted`：本地 PTY 中断按事务语义收敛；
- `unknown`：可能已经执行，但结果无法可靠确认；不要自动重新提交。

## 稳定错误码

| 错误码 | 含义与处理 |
| --- | --- |
| `AUTHORIZATION_REVOKED` | Token 已吊销；在桌面端生成新 Token 并重建连接。 |
| `SESSION_EXPIRED` | Session 退出、取消 Sharing 或服务清理；重新 Sharing。 |
| `SESSION_NOT_READY` | 当前 PTY environment 尚未准备好；等待提示符稳定后重新观察。 |
| `SESSION_BUSY` | 已有外部事务或审批中的调用；等待、终结或中断当前事务。 |
| `TRANSACTION_NOT_FOUND` | 事务不存在、已结束或句柄不属于当前 Session。 |
| `POLICY_DENIED` | 审批模式或请求参数不允许该调用。观察页长不足时增大 `maxBytes`。 |
| `SHELL_MISMATCH` | command 与已验证 Shell 方言不匹配。 |
| `COMMAND_NOT_AUDITABLE` | command 或输入未通过原文、大小或协议校验，未写入。 |
| `INTERACTIVE_COMMAND_UNSUPPORTED` | 结构化入口识别到交互命令；改用交互事务。 |
| `EXECUTION_CONTEXT_REQUIRED` | 缺少当前上下文；先 observe。 |
| `EXECUTION_CONTEXT_STALE` | 上下文已变化；先 observe，不能继续使用旧批准或旧 Probe。 |
| `OUTPUT_CURSOR_STALE` | 游标无效、无法从原位置续读，或交互终结时的观察位置过早。请重新调用 `synapse_observe`。 |
| `APPROVAL_TIMEOUT` | 审批卡片超时，视为拒绝。 |
| `APPROVAL_DENIED` | 用户拒绝调用。 |
| `INPUT_GRANT_EXHAUSTED` | 输入授权已耗尽或结构化事务没有输入授权。 |
| `INPUT_WRITE_UNKNOWN` | 自由输入或事务内输入交付结果不确定；不要自动重放。 |
| `INTERACTIVE_START_WRITE_UNKNOWN` | 交互启动写入交付结果不确定；不要自动重试，先重新观察。 |
| `EXECUTION_WRITE_UNKNOWN` | 结构化命令的写入交付结果不确定；命令可能已经执行，不要自动重试，先重新观察并由用户判断。 |

安全语义、Sharing 输出边界和审批原因见[安全模型](../concepts/security-model.md)及对应 ADR。
