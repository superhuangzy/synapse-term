# Spec Delta

## ADDED Requirements

### Requirement: Identify individual unshare actions

「已共享 Session」列表中的「取消共享」按钮 MUST 在无障碍名称中标明操作与会话名。同名项 MUST 附加能相互区分的 Session ID 后缀，使用末 4 位并在冲突时延长，短 ID 使用全长。每行显示完整 ID。

#### Scenario: Distinguish shared Sessions with matching names

- **WHEN** 两个已共享的同名 Session 的 ID 末 4 位相同
- **THEN** 逐个聚焦取消共享按钮能从无障碍名称听到不同的后缀，均与本行 ID 相符

#### Scenario: Unshare one target by keyboard

- **WHEN** 用户用键盘激活其中一个按钮且取消共享成功
- **THEN** 只移除目标的 Sharing，其他 Session 的共享状态和本地终端继续保留
- **AND** 列表中会话名已唯一的按钮恢复为操作名和会话名
