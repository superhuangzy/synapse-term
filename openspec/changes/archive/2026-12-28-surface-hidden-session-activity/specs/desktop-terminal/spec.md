# Spec Delta

## MODIFIED Requirements

### Requirement: Hidden Session output indication

未绑定到窗格的已知 Session 首次收到实时输出时，标签与全部会话列表 MUST 显示独立、可访问的“有新输出”标记。标记不得改变 PTY 状态、Sharing 或焦点，不对输出作成功或失败判断。固定的「全部会话」按钮 MUST 在有标记时显示可见提示，悬停和无障碍描述均提供带标记的隐藏会话数。按钮的无障碍名称仍为「全部会话」，原数字始终表示 Session 总数。

#### Scenario: Coalesce activity without stealing focus

- **WHEN** A 和 B 同时可见，隐藏的 C 连续收到一千段输出
- **THEN** 仅 C 的提示从无到有一次，A、B 的输出均不触发提示，历史初始化不触发提示
- **AND** C 显示、被移除或当前界面重载后，原标记消失

#### Scenario: Discover output beyond the visible tabs

- **WHEN** 420×640 窗口有 20 个 Session，只有屏幕外的第 20 项连续收到实时输出
- **THEN** 无需滚动或打开列表即可在固定入口看到提示，悬停和无障碍描述均表明 1 个会话有新输出，总数为 20
- **AND** 浏览、筛选或取消选择均保留提示，按钮可操作，当前 Session 不变

#### Scenario: Clear each marked Session independently

- **WHEN** 两个隐藏会话有新输出，用户查看其中一个
- **THEN** 按钮仍提示另 1 个会话有新输出
- **AND** 查看或移除最后一个带标记的会话，或重载当前界面后，按钮清除该提示及数量说明
