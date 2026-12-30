## ADDED Requirements

### Requirement: Distinguishable Session tabs

标签 MUST 分层呈现名称和终端类型，保留 PTY 状态与独立的新输出、Sharing 和外部执行提示。当前项、悬停和键盘焦点 MUST 能分别辨认。

#### Scenario: 同名和长名

- **WHEN** 多个 Session 同名或名称过长
- **THEN** 同名标签显示可区分的 ID 后缀，标签及关闭按钮的无障碍名称能辨认目标，完整名称可经悬停和辅助技术读取，操作只针对原 ID

#### Scenario: 从设置返回

- **WHEN** 用户从设置返回已有多个 Session 的工作区并切换至另一同名项
- **THEN** 返回时原活动项、窗格、输出与焦点保留，切换后的首行输入只到达新目标一次

### Requirement: Scroll by complete Session tabs

标签栏箭头 MUST 按完整标签滚动，是否溢出由当前可用空间决定。原有手动滚动、键盘切换、固定工具和自动显露活动项行为保持。

#### Scenario: 桌面和窄窗浏览

- **WHEN** 在默认桌面浏览器 1280×720 查看 5 或 20 项，或在 360×600 和 420×640 反复点击滚动箭头
- **THEN** 桌面至少 5 项、窄窗至少 1 项可完整显示名称区域、类型和关闭操作，滚动不切换 Session、不消除新输出且不写入 PTY

#### Scenario: 缩放与键盘

- **WHEN** 从大窗和小窗分别调整到同一尺寸，再使用方向键、Home 或 End
- **THEN** 箭头显示条件一致，首尾正确禁用，键盘切换后目标和关闭操作完整可见，固定工具不随列表移动
