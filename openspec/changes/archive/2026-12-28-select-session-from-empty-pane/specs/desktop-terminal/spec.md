# Spec Delta

## ADDED Requirements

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
