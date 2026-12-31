# Spec Delta

## ADDED Requirements

### Requirement: Identify and filter Sessions in quick switch

「全部会话」MUST 支持按名称、终端类型、PTY 状态原值或界面文字、完整 Session ID 或至少 4 个字符的 ID 片段进行忽略大小写的包含匹配。首尾空白忽略，空查询显示全部，结果按原顺序排列。同名项 MUST 在可见内容、选择和关闭控件的无障碍名称中提供可区分的 ID 后缀。筛选和浏览不得触发 Sharing、剪贴板操作或 PTY 输入。

#### Scenario: Recognize duplicate names after filtering

- **WHEN** 两个同名 Session 的 ID 末 4 位相同，用户打开「全部会话」再筛选到其中一个
- **THEN** 两项的后缀延长至可区分，筛选前后目标后缀相同，列表中名称唯一的项省略后缀
- **AND** 在窄窗口中仍能读到区分部分，行关闭按钮仅打开对应 Session 的关闭确认

#### Scenario: Find a Session by its ID

- **WHEN** 用户粘贴含首尾空白的完整 ID 或输入大小写不同的末 4 位
- **THEN** 列表包含对应 Session，Enter 仅选择当前候选所指的完整 ID
- **AND** 少于 4 个字符的非完整 ID 片段仅按其他字段匹配

#### Scenario: Find an ended Session by visible status

- **WHEN** 用户分别搜索「已退出」、`EXITED`、终端类型或名称，并清空搜索框
- **THEN** 对应的终态项可按这些字段找到，清空后恢复原顺序，提交前保留当前 Session
- **AND** 当候选因状态变化不再匹配时，直接按 Enter 不得选择替代项
