# Spec Delta

## ADDED Requirements

### Requirement: Optional macOS split shortcuts

macOS 通用设置 MUST 提供仅影响分屏方向键位的 iTerm2 预设。缺省、旧设置缺字段或值无效时沿用原键位。保存成功后，实际操作、命令面板和工具提示 MUST 同步更新，重新启动仍生效。

#### Scenario: Change and restore macOS split shortcuts

- **WHEN** macOS 用户开启 iTerm2 分屏预设
- **THEN** Cmd+D 向右拆分，Cmd+Shift+D 向下拆分，方向聚焦与搜索行为保持原样
- **AND** 关闭预设后恢复 Cmd+Shift+D 向右、Cmd+Shift+E 向下

#### Scenario: Other platforms keep existing mappings

- **WHEN** 非 macOS 用户打开通用设置或使用终端
- **THEN** 不显示 macOS 分屏预设，原分屏组合键与 Ctrl+D 的 Shell 语义不变

### Requirement: Effective settings follow successful saves

通用设置 MUST 按请求顺序基于最近一次成功结果合并、保存和应用。每次成功返回该次快照，失败须明确告知用户，不能将未保存字段混入后续无关修改。既有字号临时缩放和编辑草稿的反馈规则保持不变。

#### Scenario: Rejected theme or shortcut change

- **WHEN** 修改主题或分屏键位保存失败，随后重新进入设置并只保存字号
- **THEN** 已保存设置与已应用主题和键位继续一致，失败的修改不会随字号修改生效

#### Scenario: Two changes arrive together

- **WHEN** 两个不同字段几乎同时被修改
- **THEN** 每次成功都有对应的生效结果，最终快照包含所有成功修改，首项失败不会阻止第二项

#### Scenario: Inspect the effective terminal palette

- **WHEN** 用户修改终端自定义 ANSI 颜色后关闭自定义配色，再查看颜色编辑器
- **THEN** 色块、文字值、预览和实际终端均呈现当前内置配色，重新启用后恢复已保存的自定义颜色

### Requirement: Manual check cooldown feedback

更新检查 MUST 在上次检查发起后的 30 秒内限制重复检查。剩余等待时间须可见，切换设置页面不重置期限，不影响独立的下载、取消和手动下载入口。

#### Scenario: Fail quickly and return to settings

- **WHEN** 检查很快失败，用户在发起后第 5 秒重新进入设置
- **THEN** 重试按钮禁用并说明剩余时间，发起后满 30 秒且检查已结束时可再次发起，单击只触发一次新检查

#### Scenario: Timeout consumes the cooldown

- **WHEN** 本次检查失败时距发起已满 30 秒
- **THEN** 可以立即重试，不从完成时间重新限频
