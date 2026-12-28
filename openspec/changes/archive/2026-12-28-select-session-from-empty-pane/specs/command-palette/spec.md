# Spec Delta

## ADDED Requirements

### Requirement: Adjacent Session command availability

工作区命令面板中的「下一个会话」与「上一个会话」MUST 在存在可切换目标时启用，选择的 Session MUST 与对应工作区快捷键一致。无目标时两个命令 MUST 禁用并说明原因。

#### Scenario: 从空窗格执行相邻切换

- **WHEN** 没有活动 Session，标签列表非空，用户从命令面板执行「下一个会话」或「上一个会话」
- **THEN** 面板关闭，分别选中首项或末项。仅有一项时两者均能选中该项，执行命令的按键不会写入 PTY

#### Scenario: 相邻切换不可用

- **WHEN** 标签列表为空，或只有已经选中的一个 Session
- **THEN** 两条命令都可见、禁用并说明原因，按 Enter 不执行命令且面板保持打开
