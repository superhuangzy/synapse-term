# command-palette Specification

## Purpose

规定桌面工作区命令面板的打开方式、命令目录与可用性、搜索与键盘导航、快捷键提示，以及在复用既有能力前提下的执行边界。

## Requirements

### Requirement: Palette Open and Close

工作区和设置页 MUST 支持 `Ctrl/Cmd+Shift+P` 打开命令面板。面板 MUST 以模态层显示在顶栏与终端之上，打开时自动聚焦搜索输入框。面板接收输入时，按 `Escape`、再次按原快捷键或点击遮罩 MUST 关闭面板并恢复当前界面的操作焦点。工作区有活动 Session 时 MUST 归焦活动终端。取消 MUST NOT 执行命令、改变窗格绑定或向 PTY 写入。

#### Scenario: Open with the keyboard

- **WHEN** 用户在工作区按下 `Ctrl/Cmd+Shift+P`
- **THEN** 命令面板 MUST 显示并聚焦搜索输入框

#### Scenario: Close returns focus

- **WHEN** 工作区有活动 Session，用户在命令面板中按下 `Escape`
- **THEN** 面板 MUST 关闭，焦点 MUST 回到活动终端

#### Scenario: Toggle with the same shortcut

- **WHEN** 命令面板已打开且用户再次按下 `Ctrl/Cmd+Shift+P`
- **THEN** 面板 MUST 关闭

#### Scenario: 工作区点击遮罩取消

- **WHEN** 用户从正在运行的终端或终端查找框打开命令面板，输入搜索词后点击面板外的遮罩
- **THEN** 焦点回到活动终端，下一次键入的普通字符仅写入该 Session 一次

#### Scenario: 设置中接着编辑

- **WHEN** 用户从设置分类、按钮或文字输入框打开命令面板，通过任一取消方式关闭
- **THEN** 设置页保留原分类，焦点回到原控件。文字输入框保留内容和原选区，下一次编辑作用于该选区，后台终端没有收到按键

#### Scenario: 设置控件失效

- **WHEN** 设置页的原控件已移除、已禁用或无法聚焦，用户取消命令面板
- **THEN** 焦点回到设置页当前分类按钮，后续键盘导航可以继续

#### Scenario: 空窗格或零会话

- **WHEN** 焦点窗格为空，用户打开并取消命令面板
- **THEN** 仍有 Session 时，焦点回到原空窗格内。没有 Session 时，焦点回到可用的原控件，缺少可用控件时回到「快速新建终端会话」按钮
- **AND** 取消及随后的普通字符不会创建 Session 或写入其他终端

#### Scenario: 审批卡片优先接收按键

- **WHEN** 命令面板打开期间审批卡片出现并接焦，用户按 Escape
- **THEN** 命令面板保持打开。待审批超时后搜索框重新接焦，此时用户可正常取消面板

#### Scenario: 执行命令后由目标接焦

- **WHEN** 用户从设置页的命令面板执行「新建会话」或「返回工作区」
- **THEN** 分别由新建窗口的名称输入框或工作区的活动终端接焦，原设置控件不得抢回焦点

### Requirement: Command Catalog and Availability

命令面板 MUST 至少提供：新建会话、关闭当前会话、下一个会话、上一个会话、重命名当前会话、搜索终端、打开设置、返回工作区、共享当前会话、取消共享当前会话、放大字号、缩小字号、重置字号与关闭全部会话。命令 MUST 根据当前状态启用或禁用；禁用命令 MUST 可见但不可执行，并说明原因。

#### Scenario: Session commands are disabled without a session

- **WHEN** 当前没有活动 Session 且用户打开命令面板
- **THEN** 关闭、重命名、共享与取消共享等命令 MUST 显示为禁用，新建会话与打开设置 MUST 保持可用

#### Scenario: Shared state selects the right command

- **WHEN** 活动 Session 已共享
- **THEN** 命令面板 MUST 提供取消共享命令，而不是共享命令

### Requirement: Search and Keyboard Navigation

命令面板 MUST 支持按命令标题与关键词过滤；`ArrowUp`/`ArrowDown` MUST 在可见命令间移动选择，`Enter` MUST 执行当前选择。过滤无结果时 MUST 显示空状态且 `Enter` MUST 不执行任何命令。键盘事件 MUST NOT 写入 PTY。

#### Scenario: Filter commands by keyword

- **WHEN** 用户输入“共享”
- **THEN** 列表 MUST 只保留与共享相关的命令，并保持键盘选择有效

#### Scenario: Execute the selected command

- **WHEN** 用户用方向键选中“新建会话”并按下 `Enter`
- **THEN** 命令面板 MUST 关闭并打开新建会话弹窗

#### Scenario: Empty result is inert

- **WHEN** 搜索词没有匹配任何命令且用户按下 `Enter`
- **THEN** 系统 MUST NOT 执行命令，也不得向 PTY 写入内容

### Requirement: Shortcut Hints

每条存在既有快捷键的命令 MUST 在面板中显示该快捷键提示；快捷键文案 MUST 与 `docs/reference/shortcuts.md` 保持一致。

#### Scenario: Palette shows existing shortcut

- **WHEN** 用户在命令面板查看“搜索终端”
- **THEN** 该项 MUST 显示 `Ctrl/Cmd+F` 提示

### Requirement: Execution Boundary

命令执行 MUST 复用现有 preload API 与工作区回调；MUST NOT 新增 Session、Sharing 或 MCP 语义，MUST NOT 直接访问 PTY、Node API 或设置文件。命令面板本身 MUST NOT 成为绕过审批或共享边界的入口。

#### Scenario: Palette cannot bypass MCP approval

- **WHEN** 用户通过命令面板执行共享或外部执行相关动作
- **THEN** 系统 MUST 继续遵循既有 Sharing 与审批规则，不得因命令来源而跳过审批

#### Scenario: Palette does not write to PTY directly

- **WHEN** 用户执行任何命令面板动作
- **THEN** Renderer MUST NOT 直接向 PTY 写入字节，只能调用声明的 preload API

### Requirement: Adjacent Session command availability

工作区命令面板中的「下一个会话」与「上一个会话」MUST 在存在可切换目标时启用，选择的 Session MUST 与对应工作区快捷键一致。无目标时两个命令 MUST 禁用并说明原因。

#### Scenario: 从空窗格执行相邻切换

- **WHEN** 没有活动 Session，标签列表非空，用户从命令面板执行「下一个会话」或「上一个会话」
- **THEN** 面板关闭，分别选中首项或末项。仅有一项时两者均能选中该项，执行命令的按键不会写入 PTY

#### Scenario: 相邻切换不可用

- **WHEN** 标签列表为空，或只有已经选中的一个 Session
- **THEN** 两条命令都可见、禁用并说明原因，按 Enter 不执行命令且面板保持打开

### Requirement: Visible command selection and execution hint

命令面板 MUST 在搜索框保持焦点时标出当前命令，仅在该命令可执行时显示底部的 Enter 执行提示。内置浅色与深色下，当前项 MUST 有区别于底色变化的可见标记，与相邻背景的对比度至少 3:1。禁用项的名称、原因与已有快捷键 MUST 在选中和未选中时都清晰可读，与实际背景的对比度至少 4.5:1。

#### Scenario: 在可用命令和禁用命令间移动

- **WHEN** 仅有一个已选中的 Session，用户搜索「切换」，用方向键选择「上一个会话」
- **THEN** 该项显示选中标记、禁用原因和快捷键，底部隐藏 Enter 执行提示。按 Enter 后搜索框保持焦点，当前命令仍被选中
- **AND** 用户移到「全部会话」后，标记和辅助技术所指的当前项随之移动，底部显示 Enter 执行提示，按 Enter 打开全部会话

#### Scenario: 清空结果后恢复

- **WHEN** 输入的关键词没有匹配命令
- **THEN** 面板显示空状态，清除选择标记和 Enter 执行提示。按 Enter 后可继续编辑，按键不会写入 PTY
- **AND** 修改关键词匹配到可用命令后，选中首项并恢复执行提示

#### Scenario: 窄窗中滚动和改选

- **WHEN** 用户在 360×600 的窗口里用方向键跨越可视范围、从首项循环至末项再回到首项，随后移动鼠标到另一项
- **THEN** 键盘选择的整行和标记滚入视口。鼠标改选后只有当前项显示标记，提示按该项可用性更新，命令名称、禁用原因与已有快捷键均可辨认
