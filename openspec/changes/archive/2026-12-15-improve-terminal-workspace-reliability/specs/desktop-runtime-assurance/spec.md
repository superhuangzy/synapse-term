# Spec Delta

## ADDED Requirements

### Requirement: Last window with active work

最后一个窗口关闭时，只要仍有启动中、运行中或创建与重启尚未结算的 Session，应用 MUST 保留运行期并提供可发现的重开和显式退出入口。关闭窗口不得隐式安装更新。

#### Scenario: Reopen after detaching

- **WHEN** 有活动 Session 时关闭最后窗口，随后从 Windows 本机入口、二次启动或 macOS 激活重新打开
- **THEN** 应用回到同一运行期，原 Session ID 保持不变，界面只重新订阅实时输出，不回放关窗期间的内容

#### Scenario: No system tray available

- **WHEN** Windows 存在活动或创建中的 Session 且系统托盘不可用，用户尝试关闭最后一个窗口
- **THEN** 应用在关窗前提供取消、继续后台运行及显式退出选择，并说明如何重新打开及哪些输出不可回放

#### Scenario: Quit or installation shutdown

- **WHEN** 用户显式退出或已进入合法安装确认后的清理流程
- **THEN** 重复唤起或关窗不再创建窗口、弹出留驻选择或重复清理，全部 Session 与内嵌 MCP Server 依既有有界退出规则停止
- **AND** 完全重启后不恢复旧 Session

#### Scenario: Cleanup fails after installation confirmation

- **WHEN** 已确认安装，应用进入退出清理后 Session 清理失败，用户在失败前或失败后关闭最后窗口
- **THEN** 不再启动安装，已无窗口时仍能完成退出，保留窗口时允许显式退出，不重复清理、不重开窗口或恢复 Session

#### Scenario: Installer fails after cleanup

- **WHEN** 清理完成后提交安装报错，最后窗口已关闭或在错误发生后关闭
- **THEN** 应用能完成退出，显式退出同样有效，不会再次安装、重复清理或响应二次启动唤起
- **AND** 安装尚在进行时不得提前退出。若准备阶段在清理前失败，原有 Session 仍可继续使用

### Requirement: Restricted desktop restart

本机桌面端 MUST 通过受限 Session 操作重新启动终态项，校验目标和启动输入，遵循与创建相同的退出与安装约束，外部客户端不得获得此能力。

#### Scenario: Pending restart participates in shutdown coordination

- **WHEN** 重新启动尚未结算时请求安装确认或应用开始退出
- **THEN** 系统不得基于过期的活动集合签发可用确认，退出清理须计入该请求，退出后不再接受新的重启请求

#### Scenario: Replace exactly one entry

- **WHEN** 重新启动的状态通知先于桌面响应到达
- **THEN** 用户在原位置只看到一个新的 Session，原 ID 对应的视图和新输出提示被释放
