# split-pane-layout Specification

## Purpose

规定工作区分屏布局树、窗格与 Session 的绑定、拆分/关闭/聚焦/调整比例、标签列表联动，以及布局只存在于 Renderer 的边界。

## Requirements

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

### Requirement: Show existing Session alongside

用户 MUST 能将已有 Session 向右或向下并排显示。此操作按 ID 定位，不创建或关闭 PTY，不改变 Sharing。普通拆分仍创建同类 Shell 的新 Session。

#### Scenario: Show two existing Sessions at capacity

- **WHEN** 已保留 20 个 Session，用户将未绑定的 B 与同名的 A 并排显示
- **THEN** A 保留原位置，B 唯一显示并获得焦点，Session 总数不变

#### Scenario: Recheck the target before use

- **WHEN** 目标已在另一窗格显示、焦点窗格为空或目标已经移除
- **THEN** 已显示项只聚焦原窗格，未显示项优先填充空窗格，已移除项不得引起布局或 Session 变化

#### Scenario: Original Shell is unavailable

- **WHEN** 用户普通拆分时找不到源 Session 的启动 Shell 类型
- **THEN** 系统说明失败原因且原布局和 Session 不变，不静默改用其他 Shell

### Requirement: Usable nested panes

拆分和调整大小 MUST 按两侧子树所需的实际空间保留可用终端和可操作控件。指针、键盘和辅助技术须使用相同的分隔范围与实际位置。

#### Scenario: Insufficient space before splitting

- **WHEN** 新增窗格所需空间超过当前可用宽度或高度
- **THEN** 普通拆分在创建 PTY 前停止，并排显示也不得改变布局，用户获得调整窗口或分隔条的提示

#### Scenario: Resize an existing tree

- **WHEN** 用户拖动或用键盘调整嵌套分隔条，或缩小窗口至无法容纳所有窗格
- **THEN** 系统限制分隔位置，辅助技术可读的最小值、最大值与当前值一致，现有窗格可滚入视野且均可聚焦，不终止 Session

### Requirement: Keyboard focus follows the actual pane

焦点高亮、活动标签和实际接收输入的 Session MUST 一致。焦点在空窗格时不得继续向旧 Session 写入。多个窗格中的空窗格 MUST 能直接收起。

#### Scenario: Terminal focus changes without a left click

- **WHEN** 从 A 切换至 B 的终端正文，包括通过右键或中键使 B 实际获得键盘焦点
- **THEN** B 成为焦点窗格和活动标签，普通输入只写入 B 一次，其他控件上的焦点不得被旧终端抢回

#### Scenario: Collapse a vacant pane

- **WHEN** 用户关闭 B 的 Session 后将焦点移至其空窗格，输入普通字符再收起该窗格
- **THEN** 焦点位于空窗格内，A 未收到字符，收起操作不创建或关闭 Session，相邻窗格占用释放的空间

### Requirement: Focus after collapsing a pane

关闭焦点窗格成功或收起焦点空窗格后，若仍有窗格接管原区域，工作区 MUST 聚焦该区域内的第一个窗格。若接管区域仍有分屏，左右分屏先取左侧，上下分屏先取上方，逐层选择直到单个窗格。移除非焦点窗格时 MUST 保留原焦点窗格。确认、错误及审批卡片仍按既有优先级接收键盘输入。

#### Scenario: 关闭嵌套分屏的一侧

- **WHEN** A 在左，右侧上方是 B、下方是 C，用户确认关闭焦点窗格 C 并且关闭成功
- **THEN** B 填满右侧并获得焦点，B 的标签选中，回到终端后的第一次普通输入只写入运行中的 B 一次
- **AND** 若改为关闭焦点窗格 B，C 以相同规则接焦

#### Scenario: 接管区域也有分屏

- **WHEN** 左侧为 A，右侧上方并排显示 B 和 D，右侧下方为 C，用户成功关闭焦点窗格 C
- **THEN** B 和 D 一起占用右侧，左边的 B 接焦，A 和 D 的 Session 继续保留

#### Scenario: 先关闭 Session 再收起空窗格

- **WHEN** 左侧为 A，右侧上方为 B、下方为 C，用户从标签关闭 C 的 Session，随后收起留在原处的焦点空窗格
- **THEN** 收起前焦点在空窗格内，普通输入不写入任何 Session，收起后 B 接焦且只剩 A、B 两个原有 Session

#### Scenario: 接管区域为空窗格

- **WHEN** A 仍在左侧运行，右侧上方的 B 已空置，用户成功关闭右侧下方的焦点窗格 C
- **THEN** 右侧空窗格的「收起空窗格」接焦，普通字符不得写入 A

#### Scenario: 关闭未成功

- **WHEN** 用户取消关闭焦点窗格或关闭请求失败
- **THEN** 原布局和绑定保留，失败时显示错误，回到工作区后原窗格仍为焦点窗格
