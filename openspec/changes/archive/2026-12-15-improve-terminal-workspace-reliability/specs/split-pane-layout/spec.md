# Spec Delta

## ADDED Requirements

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
