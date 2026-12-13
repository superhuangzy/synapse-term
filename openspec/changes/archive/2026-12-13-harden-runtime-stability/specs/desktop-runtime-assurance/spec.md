## ADDED Requirements

### Requirement: Single Running Instance

应用 MUST 在创建窗口、启动 MCP 端点或加载设置之前申请单实例锁。未获得锁的第二个实例 MUST 立即退出，不得启动第二套 Session 运行时、MCP 端点或设置写入者。已运行实例收到第二实例启动请求时 MUST 恢复并聚焦现有窗口；没有可用窗口时 MUST 创建窗口。

#### Scenario: Second launch focuses the running window

- **WHEN** 应用已在运行且用户再次启动同一个可执行文件
- **THEN** 第二个进程 MUST 退出，已运行实例的窗口 MUST 被恢复、显示并获得焦点

#### Scenario: Second launch while no window is open

- **WHEN** 应用进程仍在运行但所有窗口已关闭，用户再次启动应用
- **THEN** 第二个进程 MUST 退出，已运行实例 MUST 创建并显示新窗口

#### Scenario: Second launch does not duplicate shared resources

- **WHEN** 第二个实例尝试启动
- **THEN** 它 MUST NOT 绑定 MCP 端口、写入设置文件或创建 PTY，相关资源仍只由第一个实例持有
