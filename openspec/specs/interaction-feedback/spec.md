# interaction-feedback Specification

## Purpose
规定桌面端异步操作的状态反馈、重复点击保护和破坏性操作确认，确保用户在操作等待、成功、失败及取消时获得明确反馈，并在浅色与深色主题下清楚辨认确认后果和操作控件。

## Requirements

### Requirement: Async Action Button States
所有有界异步操作按钮 MUST 具备明确的状态反馈：待命态显示操作名称；进行中态 MUST 禁用按钮、显示进行中文案并设置 `aria-busy`；完成后 MUST 恢复待命态或显示失败原因。操作进行中 MUST 忽略同一按钮的重复点击。

#### Scenario: Destructive confirm is pending
- **WHEN** 用户确认执行删除或关闭操作
- **THEN** 确认按钮 MUST 立即切换为进行中文案并禁用，重复点击 MUST 被忽略

#### Scenario: Operation succeeds
- **WHEN** 异步操作成功返回
- **THEN** 按钮 MUST 恢复待命态，操作结果通过界面状态反映

#### Scenario: Operation fails
- **WHEN** 异步操作抛出错误
- **THEN** 按钮 MUST 恢复待命态，并展示可识别的错误信息

### Requirement: Action Debounce and Double-Click Protection
桌面端所有触发异步操作的用户控件 MUST 采用 leading-edge 防连点：首次点击立即生效，请求未 settle 前忽略该控件的后续点击；请求完成后 MUST 恢复可点，且同一时刻每个控件最多允许一个未 settle 的请求。

#### Scenario: Rapid repeated click on a destructive action
- **WHEN** 用户在确认按钮上快速连续点击
- **THEN** 系统 MUST 只发起一次操作请求

### Requirement: Confirmation for Destructive Operations
关闭终端会话、批量关闭终端等破坏性操作 MUST 在执行前展示确认对话框，明确说明后果；确认对话框的面板、页眉、页脚、正文和操作文字 MUST 使用当前有效 scheme 的语义表面与文字配对，MUST NOT 依赖只匹配单一 scheme 的硬编码表面颜色；确认按钮 MUST 显示 pending 态并防连点，取消或关闭对话框 MUST 不执行操作。

#### Scenario: Close terminal requires confirmation
- **WHEN** 用户关闭单个或全部终端会话
- **THEN** 系统 MUST 先展示确认对话框，用户确认后才执行关闭，确认期间按钮显示 pending 态

#### Scenario: Cancel confirmation keeps session
- **WHEN** 用户在确认对话框点击取消或关闭
- **THEN** 系统 MUST NOT 终止任何 Session

#### Scenario: Confirmation dialog follows the active scheme
- **WHEN** 当前有效 scheme 为 `light` 或 `dark`，用户触发关闭单个、全部或左右范围的终端会话
- **THEN** 确认对话框的标题、正文、取消与关闭按钮 MUST 使用对应 scheme 的语义颜色，并保持不低于 4.5:1 的文字对比度

#### Scenario: Light scheme does not reuse dark-only surfaces
- **WHEN** 当前有效 scheme 为 `light`
- **THEN** 确认对话框 MUST NOT 呈现只在深色表面可读的文字或控件组合

### Requirement: Confirmation focus and target

关闭操作 MUST 明确标识目标和布局后果。确认框打开时优先聚焦取消，双向 Tab MUST 保持在框内，普通输入不得进入后台终端。未提交时允许 Escape 取消并归焦，提交后须保留进行中状态直到操作结算。

#### Scenario: Same alias and different close actions

- **WHEN** 用户从非活动同名标签的菜单请求关闭，或在菜单打开时按关闭快捷键
- **THEN** 菜单操作指向该标签且能根据位置辨认，快捷键不得误关活动 Session，确认说明是保留空窗格还是折叠窗格

#### Scenario: Pending close cannot be submitted twice

- **WHEN** 用户确认关闭单个 Session、窗格、左右范围或全部 Session，且请求未结算
- **THEN** 重复点击、回车和 Escape 不得重复发起或撤销请求，焦点留在框内，确认按钮显示忙碌状态且不能再次提交
- **AND** 结算后按实际结果移除成功项、保留失败项并说明原因

### Requirement: Scheme-aware action states

内置浅深色及系统跟随模式的启用按钮 MUST 在常态、悬停、按下及键盘聚焦时保持文字对比度至少 4.5:1，必要控件边界与焦点指示至少 3:1。按下、展开、键盘焦点与禁用须可辨认，禁用项不得显示可触发的悬停反馈。

#### Scenario: Read primary and destructive actions

- **WHEN** 用户操作重命名保存、错误提示确认、审批拒绝、共享撤销、下载或重启更新
- **THEN** 文字与底色配对保持可读，键盘焦点有独立可见指示，共享页能区分两种复制与取消共享，审批卡片保留原有三个决定

### Requirement: Approval card keyboard navigation

审批卡片获得焦点后，卡内的 Tab、Shift+Tab 导航 MUST 在可操作内容间循环。卡片中的键盘浏览与阅读不得向后台 PTY 写入或自动作出审批决定。用户主动接管本地终端的能力、三个审批决定和超时拒绝规则保持不变。

#### Scenario: Move across the ends of an approval card

- **WHEN** 用户在首个可聚焦项按 Shift+Tab，再按 Tab 并输入普通字符，或在末项正向跳转
- **THEN** 焦点仍在卡内，后台终端没有收到制表符或其他输入，审批仍待裁决
- **AND** 命令全文溢出时仍能滚动阅读。卡片之外的主动本地输入遵循原接管语义

#### Scenario: Overlapping confirmation and approval

- **WHEN** 关闭确认框与审批卡片先后出现，其中一个完成、取消或超时
- **THEN** 关闭确认框优先接收键盘焦点，审批保持原截止时间。确认框消失后仅仍待决的审批卡片接焦，若审批先结束则确认框保留当前焦点
- **AND** 键盘导航不得触发被遮挡的操作、重置审批截止时间或改变已提交关闭的结果

### Requirement: Reachable actions at constrained widths

应用 MUST 在标题栏留白、浮层和窗格操作共同存在时保留可见且可命中的操作区域，打开菜单后缩窗时须重新适配或关闭。

#### Scenario: Narrow workspace

- **WHEN** 360 或 420 CSS 像素宽的工作区显示长中文标签并打开全部会话或右键菜单
- **THEN** 系统窗口控件、新建、全部会话、当前会话操作和设置不相互遮挡，搜索开头和候选项在可视区域内可读

#### Scenario: Filter Sessions in a narrow viewport

- **WHEN** 浅色主题、5 个 Session、420×640 CSS 像素的视口下打开全部会话
- **THEN** 浮层左边界大于等于零，右边界不超出视口，搜索框开头与首项名称可读

#### Scenario: Interrupt in the focused pane

- **WHEN** 浅色主题、5 个 Session、1280×720 CSS 像素的视口下，焦点窗格有外部执行，用户点击“中断”按钮中心
- **THEN** 仅向对应 Session 发出一次中断，窗格数量与布局不变

#### Scenario: Stable terminal dimensions during external execution

- **WHEN** 窗格尺寸与终端字体保持不变，外部执行开始并结束，执行横幅随之出现和消失
- **THEN** 执行前、执行中和结束后，终端正文区和实际显示区各自保持原有高度，xterm 的行列数保持不变，不因状态切换向 PTY 发送额外的尺寸调整
- **AND** 横幅位于正文上方，原始命令和外部调用来源可分别查看。520 像素宽的窗口与最小窗格下，使用键盘也能查看这些信息并操作中断。查找仍可使用，横幅不遮挡终端输出

#### Scenario: Pane controls and banners

- **WHEN** 焦点窗格同时有工具栏和查找、外部执行或终态提示
- **THEN** 各可用按钮中心能命中自身，点击中断只提交一次对应操作，点击关闭不触发拆分
- **AND** 最小窗格出现执行或终态横幅时，终端正文至少保留 80×40 CSS 像素，查找输入和关闭操作仍可命中
