# desktop-runtime-assurance Specification

## Purpose
规定 Electron Preload、Main Terminal Host 与 Renderer 工作区之间的运行时契约，以及真实桌面运行时的可识别失败边界。

## Requirements

### Requirement: Main-Process Terminal Host Contract
Electron Main MUST 在主进程中实例化并持有 `@synapse-term/session-runtime`，通过 Desktop IPC adapter 处理 Session 与 PTY 操作，并只向 Renderer 暴露受限的 preload API；Renderer MUST NOT 直接访问 Node API、PTY、`SessionRuntime` 或 `SessionActor` 内部对象。Session 运行行为不得因为从 app 下沉到 package 而转移给 Renderer。

#### Scenario: Renderer requests a session operation
- **WHEN** Renderer 调用 `sessions:create`、`terminal:write` 或订阅 `terminal:output`
- **THEN** 请求经 preload 通道到达 Main 的 IPC adapter，由其调用 Main 持有的 `SessionRuntime` 并返回经过校验的结果

#### Scenario: Runtime implementation is reused without exposing Main internals
- **WHEN** 未来 TUI 或本地 Web renderer 需要复用 Session 行为
- **THEN** 运行端可以依赖 `@synapse-term/session-runtime` 的公共出口，但不得 import `apps/desktop/src/main`、PTY 对象或 Session 内部状态

### Requirement: Complete DesktopApi Contract
Electron Preload MUST 仅暴露声明的 `DesktopApi`：可选平台标识、Session、终端、应用状态、通用设置、主题及本机 MCP 管理。请求 MUST 映射到经过校验的 Main 操作，事件 MUST 使用声明的窄 IPC 通道。`DesktopApi.mcp` MUST 限于设置、运行状态、Token、Sharing、审批管理和相关事件订阅。Renderer MUST NOT 直接访问 Node API、PTY、Session 内部对象、设置文件或 MCP HTTP 端点；preload MUST NOT 提供任意 IPC 转发或 `synapse_*` 工具调用。`DesktopApi` MUST NOT 包含 Agent、Provider、模型、ACP、审计、附件或资源监控操作。本地管理能力 MUST NOT 向外部客户端暴露，外部客户端只能通过内嵌 MCP Server 访问已显式共享的 Session。

#### Scenario: Invoke declared DesktopApi operations
- **WHEN** Renderer 调用声明的 Session、终端、应用状态、通用设置或主题操作
- **THEN** Main MUST 通过对应 IPC handler 调用 `SessionRuntime`、设置控制器或主题处理逻辑，并返回声明的结果

#### Scenario: Receive Session updates
- **WHEN** Main 广播有效的 `session:changed` 事件
- **THEN** Preload MUST 将它作为 Session 变化事件送达 Renderer，且不得暴露未声明的 IPC 通道

#### Scenario: Reject undeclared renderer access
- **WHEN** Renderer 尝试调用未在 `DesktopApi` 中声明的通道
- **THEN** Main MUST 拒绝该请求且不得转发

#### Scenario: Manage MCP through the restricted preload API
- **WHEN** 用户在桌面端管理 MCP 设置或 Token、查看运行状态、共享或取消 Sharing、查看已共享 Session 或响应审批卡片
- **THEN** Renderer MUST 通过 `DesktopApi.mcp` 的声明方法请求对应 Main handler，由 Main 持有的 `McpController` 处理，不得直接访问设置文件、MCP HTTP 端点或任意工具调用入口

#### Scenario: Receive theme and MCP events
- **WHEN** Main 广播声明的 `theme:changed`、`mcp:approval`、`mcp:approval-closed` 或 `mcp:execution` 事件
- **THEN** Preload MUST 通过对应的类型化订阅方法交付事件，并提供取消订阅函数，不得向 Renderer 暴露通用 IPC 对象

#### Scenario: Keep desktop management separate from external access
- **WHEN** 外部客户端连接内嵌 MCP Server
- **THEN** 外部客户端 MUST 仅获得 `mcp-access` 定义的八个 `synapse_*` 工具并以显式共享的 `sessionId` 寻址，MUST NOT 获得 `DesktopApi.mcp` 的 Session 列表、设置、Token 或审批管理能力

### Requirement: Real Electron Runtime Readiness
在支持的桌面平台上，已打包或开发态 Electron MUST 能完成不依赖外部服务的本地终端生命周期。

#### Scenario: Exercise the local session lifecycle
- **WHEN** Electron 启动并存在可用本地 Shell
- **THEN** Renderer MUST 通过真实 Preload API 获得 Shell 环境，创建 Session、写入或重放终端数据，并关闭该 Session

#### Scenario: Surface a local runtime failure
- **WHEN** 本地 Shell 发现或 Session 创建失败
- **THEN** Renderer MUST 显示可识别的错误状态，而不得以 mock 或静态成功状态替代失败

### Requirement: Runtime-Backed Workspace Data
生产 Electron Renderer MUST 优先使用 preload 暴露的 `window.synapseTerm`。浏览器测试替身仅可在 preload 不存在时使用，且其接口行为 MUST 与 `DesktopApi` 契约一致。

#### Scenario: Electron preload is present
- **WHEN** Electron 向 Renderer 注入真实 `window.synapseTerm`
- **THEN** 工作区 MUST 使用该对象读取、创建、切换和关闭 Session，并不得用 fixture 覆盖其返回值

#### Scenario: Browser regression environment
- **WHEN** Renderer 在没有 Electron preload 的浏览器测试环境加载
- **THEN** 系统 MAY 使用同接口的测试替身，并且测试 MUST 能验证对该接口的实际调用

### Requirement: Single Running Instance

应用 MUST 在创建窗口、启动 MCP 端点或加载设置之前申请单实例锁。未获得锁的第二个实例 MUST 立即退出，不得启动第二套 Session 运行时、MCP 端点或设置写入者。已运行实例收到第二实例启动请求时 MUST 恢复并聚焦现有窗口；没有可用窗口时 MUST 创建窗口。

#### Scenario: Second launch focuses the running window

- **WHEN** 应用已在运行且用户再次启动同一个可执行文件
- **THEN** 第二个进程 MUST 退出，已运行实例的窗口 MUST 被恢复、显示并获得焦点

#### Scenario: Second launch while no window is open

- **WHEN** 应用进程仍在运行但所有窗口已关闭，用户再次启动应用
- **THEN** 第二个进程 MUST 退出，已运行实例 MUST 创建并显示新窗口

#### Scenario: Second launch does not duplicate shared resources

- **WHEN** 第二个实例尝试启动
- **THEN** 它 MUST NOT 绑定 MCP 端口、写入设置文件或创建 PTY，相关资源仍只由第一个实例持有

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

### Requirement: Last window with active work

最后一个窗口关闭时，只要仍有启动中、运行中或创建与重启尚未结算的 Session，应用 MUST 保留运行期并提供可发现的重开和显式退出入口。关闭窗口不得隐式安装更新。

#### Scenario: Reopen after detaching

- **WHEN** 有活动 Session 时关闭最后窗口，随后从 Windows 本机入口、二次启动或 macOS 激活重新打开
- **THEN** 应用回到同一运行期，原 Session ID 保持不变，界面只重新订阅实时输出，不回放关窗期间的内容

#### Scenario: No system tray available

- **WHEN** Windows 存在活动或创建中的 Session 且系统托盘不可用，用户尝试关闭最后一个窗口
- **THEN** 应用在关窗前提供取消、继续后台运行及显式退出选择，并说明如何重新打开及哪些输出不可回放

#### Scenario: Quit or installation shutdown

- **WHEN** 用户显式退出或已进入合法安装确认后的清理流程
- **THEN** 重复唤起或关窗不再创建窗口、弹出留驻选择或重复清理，全部 Session 与内嵌 MCP Server 依既有有界退出规则停止
- **AND** 完全重启后不恢复旧 Session

#### Scenario: Cleanup fails after installation confirmation

- **WHEN** 已确认安装，应用进入退出清理后 Session 清理失败，用户在失败前或失败后关闭最后窗口
- **THEN** 不再启动安装，已无窗口时仍能完成退出，保留窗口时允许显式退出，不重复清理、不重开窗口或恢复 Session

#### Scenario: Installer fails after cleanup

- **WHEN** 清理完成后提交安装报错，最后窗口已关闭或在错误发生后关闭
- **THEN** 应用能完成退出，显式退出同样有效，不会再次安装、重复清理或响应二次启动唤起
- **AND** 安装尚在进行时不得提前退出。若准备阶段在清理前失败，原有 Session 仍可继续使用

### Requirement: Restricted desktop restart

本机桌面端 MUST 通过受限 Session 操作重新启动终态项，校验目标和启动输入，遵循与创建相同的退出与安装约束，外部客户端不得获得此能力。

#### Scenario: Pending restart participates in shutdown coordination

- **WHEN** 重新启动尚未结算时请求安装确认或应用开始退出
- **THEN** 系统不得基于过期的活动集合签发可用确认，退出清理须计入该请求，退出后不再接受新的重启请求

#### Scenario: Replace exactly one entry

- **WHEN** 重新启动的状态通知先于桌面响应到达
- **THEN** 用户在原位置只看到一个新的 Session，原 ID 对应的视图和新输出提示被释放
