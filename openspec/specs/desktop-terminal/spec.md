# desktop-terminal Specification

## Purpose
规定 Windows/macOS 桌面终端工作区的 Session 创建与切换、基础终端交互、启动配置、Renderer 隔离、窗口分离与重连、终端失败状态和纯终端布局。

## Requirements

### Requirement: Terminal-Only Workspace
桌面工作区 MUST 以终端会话为主要内容，MUST NOT 展示 Agent 面板、Composer、ACP 切换或审计入口；Header MUST 只包含品牌、会话标签操作和设置入口。会话操作菜单可提供显式 Sharing；外部调用触发的审批卡片和外部执行状态遵循 ADR-0015，本地终端输入始终保持可用。

#### Scenario: Workspace loads without agent surfaces
- **WHEN** 用户打开桌面工作区
- **THEN** 页面 MUST NOT 渲染 Agent 时间线、Composer、Agent 状态条、共享 Session ID 按钮或提示词历史入口

#### Scenario: Open settings from header
- **WHEN** 用户点击 Header 的“设置”按钮
- **THEN** 系统 MUST 进入单页 Settings Workspace 并保留返回工作区入口

### Requirement: Terminal Workspace
系统 MUST 提供桌面终端工作区，允许当前用户创建、查看、切换、重命名和关闭 Terminal Session 标签页。每个活动标签 MUST 显示 Session Alias、来自运行时摘要的终端类型和表示 PTY 可用性的状态点；新建标签入口和全部会话入口 MUST 始终可达。Session Alias 只是可读名称，不得替代唯一 `sessionId`。

#### Scenario: Create a terminal tab with a default alias
- **WHEN** 用户打开新建 Session 弹窗且当前活动 Session 使用了 `终端 1`、`终端 2` 等默认名称
- **THEN** 弹窗预填当前最小未占用的 `终端 N`，用户未填写或清空名称时创建请求 MUST 使用该默认名称

#### Scenario: Switch terminal tabs
- **WHEN** 用户在多个活动 Session 标签页之间切换
- **THEN** 系统显示所选 Session 的终端状态，且不改变其他 Session 的运行状态

#### Scenario: Navigate many terminal tabs
- **WHEN** 活动 Session 数量超过标签栏可见宽度或全部会话弹层可见高度
- **THEN** 用户 MUST 能通过单行横向滚动标签栏或搜索、滚动全部会话视图选择任一 Session，且 `+`、全部会话和当前会话操作不随标签列表滚动而消失；从列表切换或窗口缩小时，活动标签 MUST 自动进入可视范围

#### Scenario: Navigate tabs with the keyboard
- **WHEN** 用户将焦点放在会话标签并使用方向键、Home 或 End
- **THEN** 系统 MUST 切换并聚焦对应 Session 标签，左右方向键在两端循环，非活动标签不进入常规 Tab 顺序；这些按键不得写入 PTY

#### Scenario: Discover session actions
- **WHEN** 用户点击可见的当前会话操作按钮或打开标签的上下文菜单
- **THEN** 系统 MUST 显示包含重命名、Sharing 与关闭命令的同一会话操作菜单，菜单不得超出视口，且支持键盘选择与 Escape 关闭

#### Scenario: Rename directly from a tab
- **WHEN** 用户双击标签或在标签获得焦点时按 F2
- **THEN** 系统 MUST 打开该 Session 的重命名界面，保留其唯一 sessionId

#### Scenario: Rename a terminal tab
- **WHEN** 用户通过标签上下文操作提交一个非空的新名称
- **THEN** 系统更新该 Session Alias 并广播更新后的 Session 摘要，且允许多个 Session 使用相同 Alias；其 `sessionId` MUST 保持不变

#### Scenario: Close a running terminal
- **WHEN** 用户关闭 PTY 仍在运行的 Session
- **THEN** UI MUST 在关闭前显示确认，并在确认后关闭目标 Session；取消确认不得影响目标 Session

#### Scenario: Session runtime state changes
- **WHEN** Main 广播某个活动 Session 的 PTY 状态或终端类型变化
- **THEN** 对应标签和全部会话视图 MUST 更新该 Session，且不得重建其他 Session 的终端状态

#### Scenario: Session status point reflects terminal availability
- **WHEN** Session 的 PTY 状态发生变化
- **THEN** 状态点 MUST 将运行中显示为绿色，将启动中显示为黄色，将失败显示为红色，将退出或中断显示为灰色

#### Scenario: Close all terminals
- **WHEN** 用户在「全部会话」面板点击“关闭全部终端”并确认
- **THEN** 全部 Session 被终止并从标签栏与全部会话列表移除，工作区回到空状态

#### Scenario: Context menu bulk close
- **WHEN** 用户右键标签页并选择“关闭当前”“关闭左侧所有”“关闭右侧所有”或“关闭所有”
- **THEN** 对应范围的 Session 被终止并从标签栏与全部会话列表移除

### Requirement: Basic Terminal Interaction
桌面终端 MUST 支持人工输入、复制、粘贴、滚动、搜索、字号缩放、可点击 Web 链接和随窗口变化调整终端尺寸。终端搜索 MUST 通过 `Ctrl/Cmd+F` 或显式触发打开，MUST NOT 仅因鼠标悬停终端区自动弹出；搜索 MUST 仅作用于当前活动 Session，支持上下翻、匹配计数、清空与 `Escape` 关闭并归还焦点。终端实例 MUST NOT 因父组件重渲染、初始输出数组引用变化或切到设置页而销毁重建；新建、切标签或返回工作区后 MUST 自动聚焦活动终端。

#### Scenario: Resize terminal
- **WHEN** 终端可视区域尺寸发生变化
- **THEN** 系统更新 xterm 渲染尺寸并向对应 PTY 发送新的行列数

#### Scenario: Search scrollback
- **WHEN** 用户在当前终端中搜索文本
- **THEN** 系统在可用滚动区中定位匹配结果且不向 PTY 写入内容

#### Scenario: Reopen an inactive terminal tab
- **WHEN** 用户选择此前未在 Renderer 中挂载的活动 Session 标签
- **THEN** 系统 MUST 重新订阅该 Session 的实时输出并仅显示该 Session 的有序终端输出

#### Scenario: Terminal survives re-render and settings round-trip
- **WHEN** 活动 Session 已输出终端内容，用户打开会话操作菜单或进入 Settings Workspace 后再返回工作区
- **THEN** 原终端实例与屏幕缓冲 MUST 保持挂载且不被销毁清空，返回后自动恢复输入焦点

#### Scenario: Explicit active-tab search
- **WHEN** 用户在活动终端按下 `Ctrl+F`（或 `Cmd+F`）并输入关键词
- **THEN** 搜索栏 MUST 仅在当前活动 Session 中查找匹配项，支持 `Enter` / `Shift+Enter` 切换结果并在按下 `Escape` 后关闭搜索栏并将焦点归还终端

#### Scenario: Zoom terminal font size
- **WHEN** 用户在工作区使用 `Ctrl+=`、`Ctrl+-` 或 `Ctrl+0`（macOS 为 `Cmd`）
- **THEN** 终端字体大小 MUST 在安全范围内放大、缩小或重置为默认大小并重新适配终端尺寸

#### Scenario: Open http/https link from terminal
- **WHEN** 终端输出包含 `http://` 或 `https://` 链接且用户点击该链接
- **THEN** 系统 MUST 通过受限外链边界在系统浏览器打开该链接，不得在应用内导航离开终端页面

### Requirement: Launch Profiles
系统 SHALL 支持由 executable、args、cwd、环境变量引用和初始尺寸组成的本地启动配置，且不得要求配置远程连接类型。受支持的本地 Shell 启动参数 MUST 遵循对应平台的用户环境初始化语义：macOS Zsh/Bash 与 Windows Git Bash MUST 以登录交互模式启动，Windows PowerShell MUST 不禁用用户 Profile，WSL MUST 保持发行版默认 Shell 的环境边界。

#### Scenario: Launch arbitrary local command
- **WHEN** 用户选择启动 `powershell.exe`、`wsl.exe` 或 `ssh.exe` 的配置
- **THEN** 系统按配置创建本地 PTY 且不创建 SSH、堡垒机或容器领域对象

#### Scenario: Launch a POSIX shell from the desktop
- **WHEN** 用户从 Finder、Explorer 或终端启动 macOS Zsh、macOS Bash 或 Windows Git Bash
- **THEN** 系统使用登录交互 Shell 参数创建 PTY，使用户登录初始化配置有机会设置 PATH 和其他用户环境

#### Scenario: Launch PowerShell with its user environment
- **WHEN** 用户从 Windows 桌面启动 PowerShell Session
- **THEN** 系统不得传入 `-NoProfile`，且 PowerShell 按默认规则加载可用的用户 Profile

#### Scenario: Launch WSL without crossing environment boundaries
- **WHEN** 用户从 Windows 桌面启动 WSL Session
- **THEN** 系统使用 WSL 默认用户 Shell 和发行版内部环境，不把 Windows 侧 CLI 路径作为 Linux PATH 的替代品

### Requirement: Header Context Controls
工作区 Header MUST 呈现 `Synapse Term` 品牌、按创建顺序排列的多 Session 标签、PTY 可用性状态点、全部会话入口、新建入口和设置按钮。Session 标签必须支持直接切换，标签列表在空间不足时横向滚动，`+` 和全部会话入口固定在标签列表右侧。Header MUST NOT 显示方言、资源监控、模型、权限或共享 ID 控件。

#### Scenario: Select a runtime session
- **WHEN** 用户从标签栏或全部会话菜单选择另一个 Session
- **THEN** Header 和 xterm MUST 切换到所选会话，且菜单关闭

#### Scenario: Enter the Settings Workspace
- **WHEN** 用户点击 Header 的“设置”按钮
- **THEN** 系统 MUST 进入 Settings Workspace 并显示真实配置内容，不显示旧的设置下拉菜单

### Requirement: Prototype Fonts and Desktop Scope
Renderer MUST 从本地资源加载 `Inter`、`Noto Sans SC` 与 `JetBrains Mono`，不得依赖网络字体；UI MUST 使用 `Inter, "Noto Sans SC", system-ui, sans-serif`，终端 MUST 使用 `"JetBrains Mono", monospace`。本变更不定义或验收移动端布局。

#### Scenario: Render offline with prototype font declarations
- **WHEN** Electron 在没有外网字体访问的情况下打开 Renderer
- **THEN** 页面 MUST 使用打包字体或准确字体回退，并保持两套基准视口的文字尺寸和布局契约

### Requirement: Window Detach and Reconnect
关闭窗口 MUST 不终止仍由 Electron Main 持有的活动 Session。

#### Scenario: Close the desktop window
- **WHEN** 用户关闭窗口且仍存在活动 Session
- **THEN** UI 与 Main 分离且 Session 继续运行

#### Scenario: Reopen the desktop window
- **WHEN** 用户重新打开桌面窗口
- **THEN** UI 重新订阅每个活动 Session 的实时输出

### Requirement: Renderer Sandbox Isolation
Electron Renderer MUST 在 sandbox 与 context isolation 下运行，并且 SHALL 无法直接访问 PTY、Node.js 文件系统或 Session 内部状态。

#### Scenario: Renderer requests a terminal action
- **WHEN** Renderer 需要创建 Session、写入终端或订阅输出
- **THEN** 请求只能通过经过校验的 preload API 和 Electron Main 转发

### Requirement: Terminal Failure States
桌面端 MUST 明确展示 Session 创建失败、PTY 退出、输出中断和会话中断状态。当活动 Session 处于 `exited`、`interrupted` 或 `failed` 终态时，终端区 MUST 显示内联状态提示条，并提供「重新启动」与「关闭」操作；「全部会话」列表 MUST 允许切换到非运行中的 Session 以查看其当前窗口保留的最后输出或错误信息。有可靠的本地 PTY 非零退出码时，桌面端 MUST 展示退出事实和数值，并允许按这段文字筛选。

#### Scenario: PTY exits unexpectedly
- **WHEN** 某个 Session 的 PTY 进程退出
- **THEN** UI MUST 将 Session 按实际结果标记为 `exited`、`failed` 或 `interrupted`，不得显示为仍连接，并在终端区展示退出状态提示条与重新启动/关闭入口

#### Scenario: Inspect an exited or failed session from all sessions list
- **WHEN** 用户打开「全部会话」并点击一个处于 `failed` 或 `exited` 状态的 Session
- **THEN** 工作区 MUST 切换到该 Session 以展示当前窗口仍保留的最后输出与状态提示条

#### Scenario: 已运行的终端以非零值退出

- **WHEN** 用户看到本地 Shell 提示符并执行 `exit 7`，PTY 报告退出码 7
- **THEN** 标签的状态说明、全部会话的可见状态及无障碍说明和终态提示条均表明已退出并包含「退出码 7」，失败状态点为红色
- **AND** 界面不得误报启动失败、推断远端任务结果或向已退出的 PTY 发送输入

#### Scenario: 检索同名项的退出码

- **WHEN** 两个同名 Session 分别以 7、23 退出，另有运行中的同名项，用户在「全部会话」输入「退出码 7」
- **THEN** 在其余字段均无匹配时只列出退出码为 7 的目标，确认前保持当前选择，按 Enter 后切换到目标
- **AND** 搜索「失败」或 ` FAILED ` 均能找到两个失败项，搜索「已退出」也包含两者，状态不匹配「启动失败」

#### Scenario: 缺少有效非零退出码

- **WHEN** PTY 零退出、因信号终止，或已有终态摘要缺少可信的非零退出码
- **THEN** 界面按已知状态提示已退出、已中断或已结束，省略数值，不得将其解释成启动失败

#### Scenario: 区分创建请求失败

- **WHEN** 本地 Shell 无法创建，创建请求被拒绝
- **THEN** 用户可以看到创建错误，列表不增加退出项，已有 Session 的状态与退出码仍对应原 ID

#### Scenario: 在当前应用进程中重新查看终态

- **WHEN** 带非零退出码的 Session 被重命名，或用户在另一个 Session 仍运行时关闭并重开窗口
- **THEN** 只要原项仍在列表，退出码和状态与首次退出通知一致，重开窗口不回放旧输出
- **AND** 重复退出通知不得覆盖首次结果，退出即撤销原 Sharing

#### Scenario: 重新启动或移除已退出项

- **WHEN** 用户对带退出码的目标选择「重新启动」或「关闭」
- **THEN** 启动失败时保留原 ID、退出信息和当前窗口可读输出，成功时仅替换该项，新 ID 不继承旧退出码或 Sharing
- **AND** 成功关闭后原项从标签和列表移除

### Requirement: Workspace Overlays, Narrow Layout, and Keyboard Ergonomics
切换视图或打开模态框时 MUST 关闭「全部会话」弹层与右键菜单；模态框 MUST 始终渲染在顶栏与弹层之上；「全部会话」弹层 MUST 使用不透明语义表面。标签栏溢出时 MUST 隐藏系统原生横向滚动条并在 360–420px 窄窗保持可读。新建 Session 弹窗 MUST 支持表单回车、`Escape` 关闭、下拉箭头与「创建会话」按钮；右键菜单 MUST 禁用无目标范围关闭项。工作区 MUST 支持高频快捷键；Windows 窗口 MUST 使用 `titleBarOverlay` 融合单顶栏并同步主题配色。

#### Scenario: Opening modal closes popover and stays on top
- **WHEN** 「全部会话」弹层已展开，用户点击新建终端会话或进入设置
- **THEN** 「全部会话」弹层 MUST 立即关闭，且新建终端弹窗完整显示在最顶层无遮挡

#### Scenario: Context menu disables empty close ranges
- **WHEN** 活动标签位于最左端或最右端，用户打开其会话操作菜单
- **THEN** 无目标的「关闭左侧所有」或「关闭右侧所有」菜单项 MUST 处于禁用状态

#### Scenario: Keyboard creation in NewSessionModal
- **WHEN** 用户打开新建终端会话弹窗并在名称输入框按回车键
- **THEN** 表单 MUST 直接提交创建 Session，按下 `Escape` MUST 关闭弹窗

#### Scenario: Windows single integrated title bar
- **WHEN** 应用在 Windows 平台运行并切换浅色/深色主题
- **THEN** 窗口控制区 MUST 融合在应用顶栏右侧不产生双标题栏，且覆盖层配色与当前主题一致

### Requirement: Renderer Crash Recovery

Renderer MUST 在顶层提供错误边界。任一工作区组件在渲染或生命周期中抛出异常时，系统 MUST 展示可识别的恢复界面，提供“重新加载”操作，并记录错误信息；MUST NOT 让整个窗口停留在白屏。重新加载后 MUST 重新挂载工作区并通过 preload API 重新订阅 Session 与 MCP 事件；Main 持有的 PTY 与 Session MUST 保持运行。

#### Scenario: Component error shows recovery UI

- **WHEN** 工作区某个组件在渲染时抛出异常
- **THEN** 窗口 MUST 显示包含错误说明与“重新加载”按钮的恢复界面，不得整窗白屏

#### Scenario: Reload reconnects without killing sessions

- **WHEN** 用户在恢复界面点击“重新加载”
- **THEN** Renderer MUST 重新挂载并重新订阅 Session 与 MCP 事件，Main 中的 PTY 与 Session MUST 继续运行

#### Scenario: Error is recorded

- **WHEN** 错误边界捕获异常
- **THEN** 系统 MUST 记录可诊断的错误信息，不得静默吞掉

### Requirement: Partial Batch Close Recovery

批量关闭（全部、左侧、右侧）MUST 逐项结算每个 Session 的关闭结果。成功关闭的 Session MUST 立即从标签栏与全部会话列表移除；关闭失败的 Session MUST 保留并展示可识别错误。MUST NOT 因单项失败把已成功关闭的 Session 留在列表，也 MUST NOT 把失败项当作已关闭。

#### Scenario: One close fails during close-all

- **WHEN** 用户确认关闭全部会话，其中一个 Session 关闭失败
- **THEN** 其余成功关闭的 Session MUST 从列表移除，失败项 MUST 保留并显示错误，工作区不得留下已关闭会话的死标签

#### Scenario: One close fails during range close

- **WHEN** 用户关闭左侧或右侧全部会话，其中一个 Session 关闭失败
- **THEN** 成功项 MUST 移除，失败项 MUST 保留并显示错误，活动 Session 的选择 MUST 与剩余列表一致

### Requirement: Terminal Clear Sequence Semantics

终端输出处理 MUST 区分 `ESC[2J` 与 `ESC[3J`：`ESC[2J` MUST 只清除当前屏幕内容并保留 scrollback；`ESC[3J` MAY 清除滚动历史。清屏 MUST 由终端解析器按到达顺序处理，MUST NOT 在写入前额外调用会清空缓冲区或强制滚动到顶部的操作。

#### Scenario: 2J preserves scrollback

- **WHEN** 终端收到包含 `ESC[2J` 的输出块且此前已有大量滚动历史
- **THEN** 当前屏幕 MUST 被清除，scrollback MUST 保留，用户仍可向上滚动查看历史

#### Scenario: 3J may clear scrollback

- **WHEN** 终端收到包含 `ESC[3J` 的输出块
- **THEN** 系统 MAY 清除滚动历史，且不得影响后续输出顺序

#### Scenario: Clear does not reorder writes

- **WHEN** 一个输出块同时包含普通文本与清屏序列
- **THEN** 文本与清屏 MUST 按原始字节顺序生效，不得出现先清屏后写入前序文本的顺序倒置

#### Scenario: User scroll position is not hijacked

- **WHEN** 用户正在向上查看历史且终端收到 `ESC[2J`
- **THEN** 系统 MUST NOT 强制把滚动位置拉回顶部；仅 `ESC[3J` 或用户显式操作可以改变历史位置

### Requirement: Repeatable local Shell detection

每次打开新建窗口 MUST 重新检测本机 Shell，检测时禁止提交，失败或无可用项时允许重试并保留用户输入。可用类型按本次手选、当前窗口上次手动新建成功类型、首个可用项的顺序选择。

#### Scenario: Retry without losing the new name

- **WHEN** 初次检测失败或为空，用户保留名称并重试，新的检测返回可用 Shell
- **THEN** 用户可直接创建，早先请求的迟到结果不得覆盖新结果或有效手选

#### Scenario: Remember only successful manual choices

- **WHEN** 用户成功手动选择非首项 Shell 后取消另一次新建、创建失败、拆分或重启
- **THEN** 下次打开仍优先选择上次手动成功类型，不可用时回退首个可用项
- **AND** 新窗口重置该记忆，不保存路径、命令或终端内容

### Requirement: Continuous terminal view within one window

同一窗口内的 Session MUST 在换绑、隐藏、拆分与折叠期间保持终端状态、滚动范围内的输出和用户阅读位置。正常滚动淘汰及显式清除历史仍生效。窗口重开只重新订阅实时输出。

#### Scenario: Repeated progress redraws

- **WHEN** A 首行有标记，随后同一行至少独立重绘 4097 次，切换到未绑定 B 再切回 A，并拆分和折叠相邻窗格
- **THEN** 在没有清除历史或超过行数上限的前提下，标记可搜索，原有输出顺序与阅读位置保留，内容不重复

#### Scenario: Early and hidden output

- **WHEN** 输出先于创建响应到达，或 Session 隐藏期间持续产生新输出
- **THEN** 显示后能依序看到仍在滚动范围内的内容，未重复写入，关闭或替换后不串入其他 Session

### Requirement: Terminal search steps and focus

查找 MUST 只在焦点窗格内计数。每次翻页只移动一次，选中项、总数与序号保持一致。切换目标、关闭查找、修改关键词或重开时不得重放旧翻页操作。

#### Scenario: Navigate three matches

- **WHEN** 两个窗格都包含匹配词，焦点窗格有三处命中，用户先后按 Enter、Shift+Enter 并循环翻页
- **THEN** 结果总数保持三处，序号与当前选中项一致，改词、重开或切换窗格后从当前查询开始

#### Scenario: Dismiss search from a terminal

- **WHEN** 搜索仍打开，用户点回终端后连续按两次 Escape
- **THEN** 第一次仅关闭搜索并归焦，第二次才交给终端

### Requirement: Keyboard selection in all Sessions

工作区 MUST 支持 `Ctrl/Cmd+Shift+O` 打开“全部会话”并聚焦搜索框。方向键改变候选，Enter 按 ID 切换，Escape 关闭并归焦。候选与当前 Session 须可区分，操作不得向 PTY 写入。

#### Scenario: Select from twenty Sessions

- **WHEN** 列表有 20 项，包含同名、未绑定与已退出项，用户过滤并用上下键移至末项
- **THEN** 候选滚入可见区域并可被辅助技术识别，提交前不改变活动 Session，提交后仅选择目标 ID
- **AND** 结果为空或候选被移除时不得选择错误项

### Requirement: Identify and filter Sessions in quick switch

「全部会话」MUST 支持按名称、终端类型、PTY 状态原值或界面文字、完整 Session ID 或至少 4 个字符的 ID 片段进行忽略大小写的包含匹配。首尾空白忽略，空查询显示全部，结果按原顺序排列。同名项 MUST 在可见内容、选择和关闭控件的无障碍名称中提供可区分的 ID 后缀。筛选和浏览不得触发 Sharing、剪贴板操作或 PTY 输入。

#### Scenario: Recognize duplicate names after filtering

- **WHEN** 两个同名 Session 的 ID 末 4 位相同，用户打开「全部会话」再筛选到其中一个
- **THEN** 两项的后缀延长至可区分，筛选前后目标后缀相同，列表中名称唯一的项省略后缀
- **AND** 在窄窗口中仍能读到区分部分，行关闭按钮仅打开对应 Session 的关闭确认

#### Scenario: Find a Session by its ID

- **WHEN** 用户粘贴含首尾空白的完整 ID 或输入大小写不同的末 4 位
- **THEN** 列表包含对应 Session，Enter 仅选择当前候选所指的完整 ID
- **AND** 少于 4 个字符的非完整 ID 片段仅按其他字段匹配

#### Scenario: Find an ended Session by visible status

- **WHEN** 用户分别搜索「已退出」、`EXITED`、终端类型或名称，并清空搜索框
- **THEN** 对应的终态项可按这些字段找到，清空后恢复原顺序，提交前保留当前 Session
- **AND** 当候选因状态变化不再匹配时，直接按 Enter 不得选择替代项

### Requirement: Hidden Session output indication

未绑定到窗格的已知 Session 首次收到实时输出时，标签与全部会话列表 MUST 显示独立、可访问的“有新输出”标记。标记不得改变 PTY 状态、Sharing 或焦点，不对输出作成功或失败判断。固定的「全部会话」按钮 MUST 在有标记时显示可见提示，悬停和无障碍描述均提供带标记的隐藏会话数。按钮的无障碍名称仍为「全部会话」，原数字始终表示 Session 总数。

#### Scenario: Coalesce activity without stealing focus

- **WHEN** A 和 B 同时可见，隐藏的 C 连续收到一千段输出
- **THEN** 仅 C 的提示从无到有一次，A、B 的输出均不触发提示，历史初始化不触发提示
- **AND** C 显示、被移除或当前界面重载后，原标记消失

#### Scenario: Discover output beyond the visible tabs

- **WHEN** 420×640 窗口有 20 个 Session，只有屏幕外的第 20 项连续收到实时输出
- **THEN** 无需滚动或打开列表即可在固定入口看到提示，悬停和无障碍描述均表明 1 个会话有新输出，总数为 20
- **AND** 浏览、筛选或取消选择均保留提示，按钮可操作，当前 Session 不变

#### Scenario: Clear each marked Session independently

- **WHEN** 两个隐藏会话有新输出，用户查看其中一个
- **THEN** 按钮仍提示另 1 个会话有新输出
- **AND** 查看或移除最后一个带标记的会话，或重载当前界面后，按钮清除该提示及数量说明

### Requirement: Single destination for workspace keyboard input

工作区 MUST 按平台和焦点分派按键。已被界面消费的按键不得进入终端，未匹配的终端按键须保留 Shell 用途。输入法合成确认、选词或取消期间不得执行工作区动作。

#### Scenario: Composition and platform control keys

- **WHEN** 输入法在命令面板、搜索、全部会话、新建或重命名中合成文字，使用方向键、Enter 或 Escape
- **THEN** 合成事件不触发界面执行、选择、关闭或提交，合成结束后另按一次才执行对应动作

#### Scenario: macOS control combinations

- **WHEN** macOS 终端收到未被系统占用的 Ctrl+F、Ctrl+T、Ctrl+W 和 Ctrl+3 到 Ctrl+8
- **THEN** 键位按终端语义处理，Cmd 的查找、新建、关闭和数字切换只触发对应界面动作
- **AND** 保留 Ctrl+Tab 的既有操作，非 macOS 保留 Ctrl+D 的终端语义

#### Scenario: Navigate tabs after mouse activation

- **WHEN** 用户先用鼠标选择标签，再聚焦标签栏并用方向键切换标签
- **THEN** 已绑定和未绑定的目标都保持键盘焦点在目标标签，旧的聚焦请求不得把后续按键送入终端

### Requirement: Cycle Sessions from an empty pane

在工作区显式切换 Session 时，`Ctrl+Tab` 和 `Ctrl+Shift+Tab` MUST 按标签顺序向后和向前循环。焦点窗格为空时，下一项 MUST 从首项开始，上一项 MUST 从末项开始。切换按键不得写入 PTY。

#### Scenario: 从空窗格选择首尾

- **WHEN** 标签依次为 A、B、C，A 显示在左侧，焦点在右侧空窗格
- **THEN** 按 `Ctrl+Tab` 聚焦左侧 A，右侧仍为空
- **AND** 从同一初态按 `Ctrl+Shift+Tab` 将隐藏的 C 显示在右侧，选中 C 的标签，随后一次普通输入只写入运行中的 C 一次

#### Scenario: 仅有一个目标

- **WHEN** 焦点在空窗格，标签列表只有 A，用户按上述任一切换键
- **THEN** 选中 A，若 A 已显示则聚焦原窗格，若 A 已结束则只显示其输出和终态

#### Scenario: 没有其他可选目标

- **WHEN** 标签列表为空或唯一一项已是活动 Session，用户按上述任一切换键
- **THEN** 当前布局、选中项和焦点保持原状，终端未收到输入

### Requirement: Optional Session Overview

工作区 MUST 提供由用户显式打开的会话总览。新 Renderer 默认关闭总览，保留现有顶部标签与「全部会话」快速切换。打开后明确切换 Session 不关闭总览，关闭总览不改变 Session、Sharing、窗格绑定或保留的终端内容。总览状态只存在于当前 Renderer 内存，关闭后重开恢复空查询和全部条件。

#### Scenario: 默认工作区与打开入口

- **WHEN** 新窗口打开，用户进入「全部会话」并选择打开会话总览
- **THEN** 原顶部导航保持可用，显式操作前总览不占终端空间，操作后总览获得查询焦点，且不创建、关闭、重启或 Sharing 任何 Session

#### Scenario: 持续查看并切换

- **WHEN** 总览已打开，用户明确选择一个 Session
- **THEN** 总览仍保持打开，已显示的目标只聚焦其窗格，隐藏目标按现有规则绑定焦点窗格，其他 Session 的运行与终端内容保持

#### Scenario: 关闭及重新打开

- **WHEN** 用户关闭总览，再次从已有入口打开
- **THEN** 关闭时释放总览空间并归还当前终端或空工作区的有效操作目标，重新打开时显示全部和空查询，不恢复已关闭视图的条件

### Requirement: Session Overview Filtering

总览 MUST 按创建顺序提供全部、新输出、已共享、运行中、已结束条件，并与现有名称、类型、状态和 ID 查询共同生效。运行中仅对应 PTY `running`，已结束对应 `exited`、`interrupted`、`failed`。数量 MUST 源自当前摘要及已有提示集合，筛选只改变总览结果，不改变标签、Session、Sharing 或快捷键顺序。

#### Scenario: 连续处理隐藏会话的新输出

- **WHEN** A 可见，隐藏的 B、C 收到输出，用户在总览选择新输出条件并明确显示 B
- **THEN** 初始列出 B、C，显示 B 后只清除 B 的提示，C 仍在结果中，总览不关闭
- **AND** 浏览、输入查询、打开菜单或取消操作均不清除提示，可见但未获焦窗格的输出不产生隐藏会话提示

#### Scenario: 元数据与查询组合

- **WHEN** 用户选择已共享条件并输入某个名称或至少四位 ID 片段
- **THEN** 只显示同时匹配 Sharing 和文本条件的目标，同名项提供可区分后缀，清空查询不清除已选条件，切回全部保留原创建顺序

#### Scenario: 运行中与终态实时变化

- **WHEN** Session 退出、重命名、重启、取消 Sharing 或被移除
- **THEN** 总览按最新 ID、状态、退出码和提示集合更新结果与数量，所有标签仍可见且原活动 Session 不因筛选自动切换，不将 PTY 状态解释成远端命令结果

#### Scenario: 无会话与无匹配结果

- **WHEN** 没有 Session 或当前查询和条件没有匹配结果
- **THEN** 总览显示对应的可识别空态，已有新建入口仍可达，无匹配时提供重置查询及条件的操作，不隐式新建或选择 Session

### Requirement: Session Overview Targeted Interaction

总览的选择与行操作 MUST 分离，操作始终绑定完整 `sessionId` 并复用既有会话菜单与确认。查询和候选浏览不切换 Session 或写入 PTY。宽窗使用可关闭侧边区域，窄窗使用有限高度上方区域并保留终端宽度。浅深色与自定义主题 MUST 保持可读，当前 Session 与键盘候选可分别辨认。

#### Scenario: 操作非活动同名目标

- **WHEN** 用户打开非活动同名项的菜单，选择重命名、Sharing、并排或关闭
- **THEN** 菜单与既有确认指向该完整 ID，不先切换活动 Session，取消或失败保持其他 Session、Sharing 及原绑定，筛选不改变既有全部及左右范围关闭的含义

#### Scenario: 键盘确认与输入法

- **WHEN** 用户在查询框输入、用上下键移动候选，或处于输入法组合期间
- **THEN** 这些操作不切换 Session、不发送 PTY 输入，只有非组合态 Enter 才选择当前有效候选，选择后首个普通字符仅进入目标一次，长按 Enter 的重复事件不进入终端

#### Scenario: 候选因实时变化失效

- **WHEN** 高亮候选被移除或不再匹配当前条件，用户直接按 Enter
- **THEN** 保留无有效候选的状态，不自动选择同一位置或相邻目标，用户可重新浏览候选后明确选择

#### Scenario: 关闭与覆盖层焦点

- **WHEN** 焦点在总览内时按 Escape，或其会话操作打开确认、重命名、错误或审批卡片
- **THEN** Escape 关闭总览并归焦，覆盖层仍按原优先级接收输入，覆盖层内输入零写入后台终端；焦点在终端时 Escape 不关闭总览，原终端查找语义保持

#### Scenario: 响应式与视图连续性

- **WHEN** 1280×720 工作区打开总览，随后缩至 420×640 或 360×600，进入设置后返回，再关闭总览
- **THEN** 总览和终端均有可操作区域，窄窗总览位于终端上方且内容可滚动，控件不横向溢出，Session、分屏绑定与终端保留内容一致，关闭后恢复原布局空间

### Requirement: Explicit selection in Session Overview

用户 MUST 能在会话总览中主动进入多选，按完整 Session ID 勾选非连续目标。勾选、查看当前 Session、键盘候选和行菜单是独立操作。

#### Scenario: 选择多个目标

- **WHEN** 用户在 20 项中的已结束条件下进入多选，用鼠标或键盘勾选第 2、5、8 项
- **THEN** 已选数量为 3，复选框可按名称与 ID 辨认，未勾选时关闭已选不可用，勾选不切换当前 Session、清除新输出、改变 Sharing 或向 PTY 写入

#### Scenario: 隐藏选择与失效目标

- **WHEN** 用户改变查询或条件，目标改名、退出、被移除或重启为新 ID
- **THEN** 保持仍存在的勾选并提示已选总数和其中被筛选隐藏的数量，丢弃已移除的 ID，新建或替换的 Session 不继承勾选

#### Scenario: 清空与退出

- **WHEN** 用户清空勾选、退出多选或关闭总览后重新打开
- **THEN** 选择清空，无关闭请求，正常切换、行菜单、查询和 Escape 仍遵循已有约定

### Requirement: Fixed batch close targets

关闭已选、全部或左侧及右侧范围 MUST 在打开确认时固定目标 ID 集合。原范围按完整创建顺序计算并排除左右锚点，不受筛选影响。确认前后均不得通过位置或名称替换 ID。

#### Scenario: 核对清单

- **WHEN** 用户请求批量关闭，其中有同名、运行、结束、已共享或被筛选隐藏的项
- **THEN** 确认列出每项目标名称、可读取的完整 ID、当前状态及 Sharing，说明总数、启动或运行数量、终止 PTY、Sharing 失效与布局后果，初始聚焦取消

#### Scenario: 确认期间列表更新

- **WHEN** 确认期间有新增项、同名替换项，或已有目标的名称、PTY 状态、Sharing 变化
- **THEN** 保持原集合上限，按最新摘要显示存续目标，排除消失项，目标为空不得提交。新增项和替换项不接收关闭请求

#### Scenario: 窄窗键盘与取消

- **WHEN** 在 360×600、420×640 或 1280×720 的浅深色工作区中核对长清单，按 Tab、Shift+Tab 并取消
- **THEN** 可用键盘滚动阅读且操作始终可达，焦点保持在确认内。取消不关闭任何项，多选保持原勾选并在没有更高优先级覆盖层时归焦总览操作

#### Scenario: 只提交一次

- **WHEN** 提交后请求尚未结算，用户重复确认、按 Escape 或有审批卡片到达
- **THEN** 确认保持在前，显示忙碌且禁用重复提交与取消，后台终端零误写，审批超时与优先级沿用原规则

### Requirement: Selected close recovery

关闭已选 MUST 逐项结算，成功项移除，未完成项可辨认且不自动重试。用户只能经再次明确确认后重试剩余项。

#### Scenario: 一次确认清理三项

- **WHEN** 只选第 2、5、8 项并确认，三项成功关闭
- **THEN** 保留其余 17 项，包括结束项 3、当前项 11 和已共享项 15，未选项仍保有输出与窗格绑定，已关闭项不再勾选

#### Scenario: 部分失败后再次确认

- **WHEN** 第 5 项关闭失败，其他两项成功，随后新建一个同名 Session
- **THEN** 显示成功和未完成数量及可辨认的失败目标和原因，按真实状态刷新 Sharing，不恢复已撤销的 Sharing。仍勾选的只有第 5 项，重新发起关闭已选时只确认该 ID，已成功项和新项均不重放

### Requirement: Distinguishable Session tabs

标签 MUST 分层呈现名称和终端类型，保留 PTY 状态与独立的新输出、Sharing 和外部执行提示。当前项、悬停和键盘焦点 MUST 能分别辨认。

#### Scenario: 同名和长名

- **WHEN** 多个 Session 同名或名称过长
- **THEN** 同名标签显示可区分的 ID 后缀，标签及关闭按钮的无障碍名称能辨认目标，完整名称可经悬停和辅助技术读取，操作只针对原 ID

#### Scenario: 从设置返回

- **WHEN** 用户从设置返回已有多个 Session 的工作区并切换至另一同名项
- **THEN** 返回时原活动项、窗格、输出与焦点保留，切换后的首行输入只到达新目标一次

### Requirement: Scroll by complete Session tabs

标签栏箭头 MUST 按完整标签滚动，是否溢出由当前可用空间决定。原有手动滚动、键盘切换、固定工具和自动显露活动项行为保持。

#### Scenario: 桌面和窄窗浏览

- **WHEN** 在默认桌面浏览器 1280×720 查看 5 或 20 项，或在 360×600 和 420×640 反复点击滚动箭头
- **THEN** 桌面至少 5 项、窄窗至少 1 项可完整显示名称区域、类型和关闭操作，滚动不切换 Session、不消除新输出且不写入 PTY

#### Scenario: 缩放与键盘

- **WHEN** 从大窗和小窗分别调整到同一尺寸，再使用方向键、Home 或 End
- **THEN** 箭头显示条件一致，首尾正确禁用，键盘切换后目标和关闭操作完整可见，固定工具不随列表移动
