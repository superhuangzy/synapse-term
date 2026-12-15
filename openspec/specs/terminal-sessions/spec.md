# terminal-sessions Specification

## Purpose
规定与 SSH、堡垒机、容器等连接拓扑无关的本地 PTY Terminal Session 模型，包括 Electron Main 所有权、PTY/attachment 状态、实时输出、生命周期和资源上限。

## Requirements

### Requirement: Transport-Agnostic Local PTY Session
系统 MUST 将 Terminal Session 建模为本地 PTY、终端状态、输入输出和历史，而不是 SSH、堡垒机、容器或服务器连接；Electron Main MUST NOT 解析连接拓扑。

#### Scenario: User connects through a bastion
- **WHEN** 用户在终端内自行执行多跳 SSH 命令
- **THEN** Session 继续作为同一个本地 PTY 被管理且 Main 不解析连接拓扑

### Requirement: Main-Owned PTY
Electron Main 进程 MUST 持有所有 PTY、Session 状态和输出序列，Electron Renderer 或窗口生命周期不得拥有 PTY。

#### Scenario: Renderer crashes
- **WHEN** Electron Renderer 意外重载或崩溃
- **THEN** Main 中的 PTY 和 Session 保持运行，新 Renderer 继续订阅实时输出

### Requirement: Minimal Session State
系统 SHALL 维护 PTY 状态与终端元数据，避免把无关状态压缩为单一枚举。

#### Scenario: Running session without UI
- **WHEN** PTY 正在运行而窗口尚未打开或 Renderer 已重载
- **THEN** PTY 状态保持 `running`，Session 继续由 Main 持有

### Requirement: In-Memory Session Lifecycle
Session 状态 MUST 仅保存在应用运行期的内存中；应用退出后所有 Session 终止，MUST NOT 提供跨重启恢复、持久化历史或回放。

#### Scenario: Application restarts
- **WHEN** 用户退出并重新启动应用
- **THEN** 应用以无 Session 的全新状态启动，不显示或恢复旧 Session

### Requirement: Ordered Output Events
Electron Main MUST 为每个 Session 的 PTY 输出分配严格递增 sequence，并将同一有序事件用于实时订阅者。

#### Scenario: Multiple output consumers
- **WHEN** 多个 UI 订阅者同时消费输出
- **THEN** 每个消费者观察到相同顺序且慢消费者不阻塞 PTY ingestion

### Requirement: Bounded Ordered Terminal Output Frames
Electron Main MUST 在向 Renderer 广播前将任意大小的 PTY 输出拆成不超过 IPC 输出预算的 UTF-8 完整分片；每个分片 MUST 使用新的严格递增 sequence，且所有消费者 MUST 观察到与原始 PTY 输出相同的字节顺序。

#### Scenario: PTY emits output larger than one IPC frame
- **WHEN** 一个 Terminal Session 的 PTY 一次回调返回超过 IPC 单帧上限的输出
- **THEN** Main MUST 生成多个有序输出事件并广播多个有界输出帧，Renderer MUST 按 sequence 连续写入终端且不丢弃分片

#### Scenario: Output contains multibyte UTF-8 characters
- **WHEN** Main 在分片边界遇到多字节 UTF-8 字符
- **THEN** Main MUST NOT 拆开该字符或产生替换字符，拼接所有分片后 MUST 与原始输出字节等价

### Requirement: Session Detach Lifecycle
关闭窗口 MUST 只分离 UI，不终止活动 Session；显式退出应用 MUST 终止全部 Session。

#### Scenario: Window closed on macOS
- **WHEN** 用户关闭窗口且仍存在活动 Session，应用进程继续运行
- **THEN** UI 与 Main 分离且 Session 继续运行，重新打开窗口后继续订阅实时输出

#### Scenario: Explicit application quit
- **WHEN** 用户选择退出应用且存在活动 Session
- **THEN** Main 终止全部 Session 并释放全部 PTY

### Requirement: Closed Session Removal
用户显式关闭 Session 后，该 Session MUST 从活动列表与全部会话视图中移除，MUST NOT 以 `exited` 状态继续展示；只有 PTY 自行退出且未被用户关闭的 Session MAY 以 `exited` 状态保留。

#### Scenario: Closed session disappears
- **WHEN** 用户关闭一个终端会话
- **THEN** 该 Session 从标签栏和全部会话列表中移除，且不显示“终端已退出”

### Requirement: Multi-Session Resource Limits
Main MUST 支持默认最多 20 个活动 Session，并对 Session 数执行硬限制。

#### Scenario: Session limit reached
- **WHEN** 用户达到活动 Session 上限后请求新建 Session
- **THEN** Main 拒绝请求并返回可识别的资源限制错误

### Requirement: Resize Propagation
Electron Main MUST 将控制 UI 的终端行列变化应用到对应 PTY。

#### Scenario: Detached session resize
- **WHEN** Session 没有控制 UI attachment
- **THEN** Main 保留最后有效尺寸直到 UI 重连或配置改变

### Requirement: Shell Environment Initialization
本地 PTY Session MUST 将桌面进程继承的环境与启动配置中的显式环境覆盖合并后传给 Shell，并由平台对应的 Shell 启动规则完成用户环境初始化。

#### Scenario: macOS GUI session discovers user commands
- **WHEN** 应用从 Finder 启动并创建 macOS Zsh 或 Bash Session，且用户在登录 Shell 配置中声明了额外 PATH 目录
- **THEN** Session 内的 Shell MUST 能发现该 PATH 目录中的可执行命令

#### Scenario: Windows desktop session inherits environment
- **WHEN** 应用从 Windows Explorer 启动并创建 Git Bash 或 PowerShell Session，且命令目录已经存在于桌面进程继承的用户环境或 Shell Profile 中
- **THEN** PTY MUST 接收该环境并能按对应 Shell 规则发现命令

### Requirement: Output Consumer Isolation

Session 输出与 PTY 退出事件的分发 MUST 隔离每个消费者：单个监听器抛错 MUST NOT 成为未处理拒绝、终止 Main 进程、阻塞后续输出分发或阻止 `pty_exit` 送达。分发实现 MUST 为异步入队任务附加拒绝处理；监听器异常 MUST 被记录，其他监听器 MUST 继续收到同一事件。

#### Scenario: A throwing output listener does not stop others

- **WHEN** 一个 Session 输出事件有多个监听器，其中一个抛出异常
- **THEN** 其他监听器 MUST 仍收到该事件，Session MUST 保持运行，Main 进程 MUST NOT 因未处理拒绝退出

#### Scenario: PTY exit survives a listener failure

- **WHEN** 输出监听器在处理前一批数据时抛错，随后 PTY 退出
- **THEN** `pty_exit` MUST 仍被分发，Session 状态 MUST 按退出码更新，等待退出的调用方 MUST 被唤醒

#### Scenario: Enqueue rejection is contained

- **WHEN** 输出或退出入队任务内部抛错导致 promise 拒绝
- **THEN** 该拒绝 MUST 被捕获并记录，后续入队任务 MUST 继续按顺序执行

### Requirement: Close outcome and late exit

显式请求终止 Session 时，系统 MUST 立即使原 Sharing 失效。成功关闭须有退出证据，等待超时 MUST 返回可识别的未确认结果，保留后续退出处理及重试能力。重复通知不得重复清理。

#### Scenario: Exit is confirmed in time

- **WHEN** PTY 同步退出或在等待期限内发出退出通知
- **THEN** 关闭成功，目标从列表移除，相关 Sharing 与审批只清理一次

#### Scenario: Exit is delayed or never confirmed

- **WHEN** 等待到期时仍没有退出证据
- **THEN** 关闭不得报告成功，用户可重试，原 Sharing 不再有效
- **AND** 若后续收到退出通知，目标不得继续显示运行中，后续移除不得重复触发清理

### Requirement: Atomic Session capacity and restart

创建与重新启动 MUST 共同遵守容量上限。重新启动只能替换用户选定的已退出、失败或中断项，成功后使用新 ID，不继承原 Sharing。失败时旧项及其可见输出 MUST 保留。

#### Scenario: Concurrent creates at the limit

- **WHEN** 只剩一个空位且两个创建请求同时到达
- **THEN** 最多一个成功，另一项收到明确的资源限制反馈，创建失败后空位仍可使用

#### Scenario: Restart at capacity

- **WHEN** 已达上限，用户重新启动已退出的 Session
- **THEN** 成功时原位置仅保留一个新 Session，其他项不变，不需要用户先删除任何条目
- **AND** 目标缺失、仍在运行、已被另一请求替换或新进程启动失败时，不得误删旧项或创建重复项

### Requirement: Resize on reattachment

终端重新连接时，已成功应用的相同行列 MUST 保持不变，避免多余调整触发输出重绘。实际尺寸变化和上次未成功的尺寸调整仍须送达 PTY。

#### Scenario: Reopen at the same size

- **WHEN** 终端界面在相同行列下重新订阅，Shell 没有主动重绘
- **THEN** 应用不额外触发相同尺寸的重绘，重新订阅之后的新输出可以正常显示

#### Scenario: Terminal font loads after reattachment

- **WHEN** 同尺寸窗口重新订阅活动 Session 时，终端字体仍在加载
- **THEN** 实时输出继续按序送达，首次上报的 PTY 尺寸依据当前可见窗格和已就绪的终端字形计算，避免临时字格引起额外重绘
- **AND** 字体不可用或加载失败时仍可用回退字体显示并适配终端。视图隐藏、换绑或卸载后，迟到的测量结果不会调整原 Session，也不抢走等待期间移至标签、搜索框或弹窗的焦点。后续真实尺寸变化仍可生效

#### Scenario: Retry a failed resize

- **WHEN** 首次调整到新尺寸失败后再次请求同样的行列
- **THEN** 可以重试。成功调整时 PTY 主动发出的实时输出仍完整送达，不按文字内容过滤

### Requirement: Environment probe recovery

当前 PTY 环境验证 MUST 对诊断写失败及时收尾。被暂缓的可见内容在释放时 MUST 有独立递增的显示序号，不增加协议输出或向外暴露探针。

#### Scenario: Release pending echo after timeout

- **WHEN** 同一块中正常前缀已显示，疑似回显的后缀在超时或替换探针时才确定需要显示
- **THEN** 按序号去重的终端仍按原顺序收到全部可见文字且仅一次，外部输出没有重复片段

#### Scenario: Diagnostic write throws

- **WHEN** 诊断写入被后端拒绝或抛错
- **THEN** 本次验证立即以只观察和写入被拒绝的结果结束，不等待超时，不遗留异步异常，后续可重新验证
