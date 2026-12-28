# Spec Delta

## MODIFIED Requirements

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
