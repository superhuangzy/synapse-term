# Spec Delta

## MODIFIED Requirements

### Requirement: Terminal Failure States
桌面端 MUST 明确展示 Session 创建失败、PTY 退出、输出中断和会话中断状态。当活动 Session 处于 `exited`、`interrupted` 或 `failed` 终态时，终端区 MUST 显示内联状态提示条，并提供「重新启动」与「关闭」操作；「全部会话」列表 MUST 允许切换到非运行中的 Session 以查看其当前窗口保留的最后输出或错误信息。有可靠的本地 PTY 非零退出码时，桌面端 MUST 展示退出事实和数值，并允许按这段文字筛选。

#### Scenario: PTY exits unexpectedly
- **WHEN** 某个 Session 的 PTY 进程退出
- **THEN** UI MUST 将 Session 按实际结果标记为 `exited`、`failed` 或 `interrupted`，不得显示为仍连接，并在终端区展示退出状态提示条与重新启动/关闭入口

#### Scenario: Inspect an exited or failed session from all sessions list
- **WHEN** 用户打开「全部会话」并点击一个处于 `failed` 或 `exited` 状态的 Session
- **THEN** 工作区 MUST 切换到该 Session 以展示当前窗口仍保留的最后输出与状态提示条

#### Scenario: 已运行的终端以非零值退出

- **WHEN** 用户看到本地 Shell 提示符并执行 `exit 7`，PTY 报告退出码 7
- **THEN** 标签的状态说明、全部会话的可见状态及无障碍说明和终态提示条均表明已退出并包含「退出码 7」，失败状态点为红色
- **AND** 界面不得误报启动失败、推断远端任务结果或向已退出的 PTY 发送输入

#### Scenario: 检索同名项的退出码

- **WHEN** 两个同名 Session 分别以 7、23 退出，另有运行中的同名项，用户在「全部会话」输入「退出码 7」
- **THEN** 在其余字段均无匹配时只列出退出码为 7 的目标，确认前保持当前选择，按 Enter 后切换到目标
- **AND** 搜索「失败」或 ` FAILED ` 均能找到两个失败项，搜索「已退出」也包含两者，状态不匹配「启动失败」

#### Scenario: 缺少有效非零退出码

- **WHEN** PTY 零退出、因信号终止，或已有终态摘要缺少可信的非零退出码
- **THEN** 界面按已知状态提示已退出、已中断或已结束，省略数值，不得将其解释成启动失败

#### Scenario: 区分创建请求失败

- **WHEN** 本地 Shell 无法创建，创建请求被拒绝
- **THEN** 用户可以看到创建错误，列表不增加退出项，已有 Session 的状态与退出码仍对应原 ID

#### Scenario: 在当前应用进程中重新查看终态

- **WHEN** 带非零退出码的 Session 被重命名，或用户在另一个 Session 仍运行时关闭并重开窗口
- **THEN** 只要原项仍在列表，退出码和状态与首次退出通知一致，重开窗口不回放旧输出
- **AND** 重复退出通知不得覆盖首次结果，退出即撤销原 Sharing

#### Scenario: 重新启动或移除已退出项

- **WHEN** 用户对带退出码的目标选择「重新启动」或「关闭」
- **THEN** 启动失败时保留原 ID、退出信息和当前窗口可读输出，成功时仅替换该项，新 ID 不继承旧退出码或 Sharing
- **AND** 成功关闭后原项从标签和列表移除
