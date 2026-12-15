# Spec Delta

## ADDED Requirements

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
