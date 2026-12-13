# split-pane-layout Specification

## Purpose

规定工作区分屏布局树、窗格与 Session 的绑定、拆分/关闭/聚焦/调整比例、标签列表联动，以及布局只存在于 Renderer 的边界。

## ADDED Requirements

### Requirement: Pane Layout Model

工作区 MUST 支持由水平或垂直拆分组成的窗格树。每个窗格 MUST 最多绑定一个 Session，每个 Session MUST 最多出现在一个窗格。布局树 MUST 只存在于 Renderer 运行期内存，不写入设置文件、不跨应用重启恢复。未绑定 Session 的窗格 MUST 显示空状态。

#### Scenario: One session per pane

- **WHEN** 一个 Session 已绑定到某个窗格
- **THEN** 其他窗格 MUST NOT 同时显示该 Session；选择该 Session 的其他入口 MUST 聚焦已绑定窗格

#### Scenario: Layout resets on restart

- **WHEN** 用户退出并重新启动应用
- **THEN** 工作区 MUST 回到单窗格空状态，不恢复上次分屏布局

### Requirement: Split and New Session

焦点窗格 MUST 支持水平或垂直拆分。拆分 MUST 在保留原窗格与原 Session 的同时创建新窗格，并在新窗格中创建一个新 Session；新 Session MUST 使用与当前活动 Session 相同的 Shell 类型与启动目录规则。拆分 MUST NOT 关闭、重启或移动原 Session。

#### Scenario: Split right creates a new session

- **WHEN** 用户对活动窗格执行水平拆分
- **THEN** 原窗格保持原 Session，新窗格创建并显示一个新 Session，布局变为左右两栏

#### Scenario: Split down creates a new session

- **WHEN** 用户对活动窗格执行垂直拆分
- **THEN** 布局变为上下两栏，新窗格创建并显示一个新 Session

#### Scenario: Split failure leaves layout unchanged

- **WHEN** 新 Session 创建失败
- **THEN** 布局 MUST 保持拆分前状态，原 Session MUST 继续运行，并显示可识别错误

### Requirement: Focus and Keyboard Movement

工作区 MUST 维护唯一焦点窗格。用户点击窗格 MUST 把焦点切换到该窗格；`Ctrl/Cmd+Alt+ArrowLeft/Right/Up/Down` MUST 按视觉方向移动到相邻窗格。焦点窗格 MUST 有可见焦点指示，终端输入 MUST 只写入焦点窗格的 Session。

#### Scenario: Click focuses a pane

- **WHEN** 用户点击非焦点窗格
- **THEN** 该窗格获得焦点，后续键盘输入 MUST 写入该窗格的 Session

#### Scenario: Directional focus movement

- **WHEN** 布局为左右两栏且焦点在左窗格，用户按下 `Ctrl/Cmd+Alt+ArrowRight`
- **THEN** 焦点 MUST 移动到右窗格；没有对应方向窗格时焦点 MUST 保持不变

#### Scenario: Only the focused pane receives input

- **WHEN** 焦点在左窗格且用户输入命令
- **THEN** 只有左窗格的 Session MUST 收到输入，右窗格 MUST NOT 收到字节

### Requirement: Pane Resize

相邻窗格之间 MUST 提供可拖拽分隔条。拖拽 MUST 调整两侧比例并保持每个窗格的最小尺寸；释放后终端 MUST 重新适配行列数。分隔条 MUST 支持键盘调整或提供等价的可访问操作。

#### Scenario: Drag divider resizes panes

- **WHEN** 用户拖动左右窗格之间的分隔条
- **THEN** 两侧比例 MUST 随之变化，两个窗格 MUST 保持最小尺寸且终端重新适配

#### Scenario: Minimum size is enforced

- **WHEN** 用户把分隔条拖到某一侧小于最小尺寸
- **THEN** 比例 MUST 被限制在允许范围内，窗格不得被压缩到不可用

### Requirement: Close Pane

关闭窗格 MUST 关闭该窗格绑定的 Session；Session 仍在运行时 MUST 先显示确认。关闭后布局树 MUST 折叠，由相邻窗格填充空间；关闭最后一个窗格 MUST 回到单窗格空状态。取消确认 MUST NOT 改变布局或 Session。

#### Scenario: Close a pane with a running session

- **WHEN** 用户关闭一个绑定运行中 Session 的窗格并确认
- **THEN** 该 Session MUST 被关闭，布局 MUST 折叠为剩余窗格

#### Scenario: Cancel close keeps layout

- **WHEN** 用户在关闭窗格的确认对话框中取消
- **THEN** 布局与 Session MUST 保持不变

#### Scenario: Close the last pane

- **WHEN** 用户关闭布局中最后一个窗格
- **THEN** 工作区 MUST 回到单窗格空状态

### Requirement: Tab Binding Integration

标签列表 MUST 继续展示所有 Session，包括未绑定到任何窗格的 Session。选择已绑定 Session 的标签 MUST 聚焦其窗格；选择未绑定 Session MUST 将其绑定到焦点窗格，原窗格的 Session MUST 保持运行并仍可从标签列表选择。MUST NOT 因标签切换关闭任何 Session。

#### Scenario: Selecting a bound tab focuses its pane

- **WHEN** 用户选择已在某个窗格中显示的 Session 标签
- **THEN** 焦点 MUST 移动到该窗格，不创建新窗格

#### Scenario: Binding an unbound session

- **WHEN** 用户选择未绑定到任何窗格的 Session 标签
- **THEN** 该 Session MUST 绑定到焦点窗格，原窗格 Session MUST 继续运行并保留在标签列表

### Requirement: Renderer-Only Layout Boundary

分屏布局 MUST 只影响 Renderer 的显示与焦点。MUST NOT 改变 Session 身份、PTY 生命周期、输出历史、Sharing 边界、MCP 能力或输出脱敏；MUST NOT 新增 preload 通道或 Main 侧布局状态。外部客户端 MUST 继续按 `sessionId` 访问已共享 Session，与窗格布局无关。

#### Scenario: External access is independent of layout

- **WHEN** 用户把已共享 Session 放入某个窗格或关闭该窗格
- **THEN** 外部客户端对该 Session 的访问 MUST 只遵循既有 Sharing 与审批规则，不受窗格布局影响
