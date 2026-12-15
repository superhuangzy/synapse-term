# Spec Delta

## ADDED Requirements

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

### Requirement: Hidden Session output indication

未绑定到窗格的已知 Session 首次收到实时输出时，标签与全部会话列表 MUST 显示独立、可访问的“有新输出”标记。标记不得改变 PTY 状态、Sharing 或焦点，不对输出作成功或失败判断。

#### Scenario: Coalesce activity without stealing focus

- **WHEN** A 和 B 同时可见，隐藏的 C 连续收到一千段输出
- **THEN** 仅 C 的提示从无到有一次，A、B 的输出均不触发提示，历史初始化不触发提示
- **AND** C 显示、被移除或当前界面重载后，原标记消失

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
