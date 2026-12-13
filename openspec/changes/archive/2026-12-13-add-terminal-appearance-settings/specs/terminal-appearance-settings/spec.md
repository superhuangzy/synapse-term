# terminal-appearance-settings Specification

## Purpose

规定终端字号、字体、光标样式与 scrollback 上限的本地持久化、实时应用、缩放快捷键联动和设置界面，使用户的外观偏好跨重启保留且不影响 Session 与外部访问语义。

## ADDED Requirements

### Requirement: Persisted Terminal Appearance

通用设置 MUST 包含 `terminalAppearance`，至少含 `fontSize`、`fontFamily`、`cursorStyle` 与 `scrollback`。默认值 MUST 为字号 14、内置等宽字体、`block` 光标与 10,000 行 scrollback。字号 MUST 限制在 10–26，scrollback MUST 限制在 1,000–50,000，`cursorStyle` MUST 为 `block`、`underline` 或 `bar`，字体 MUST 来自内置可选集合。任一字段缺失或非法时 MUST 只对该字段回退默认值，不得丢弃其余合法字段。

#### Scenario: First run uses defaults

- **WHEN** 设置文件中没有 `terminalAppearance`
- **THEN** 终端 MUST 使用字号 14、内置等宽字体、`block` 光标与 10,000 行 scrollback

#### Scenario: Invalid field falls back independently

- **WHEN** 设置文件中的字号为 99、字体未知，但 scrollback 为 20,000
- **THEN** 字号与字体 MUST 回退默认值，scrollback MUST 保持 20,000

#### Scenario: Appearance survives restart

- **WHEN** 用户把字号改为 18、光标改为 `bar` 并重启应用
- **THEN** 新窗口中的终端 MUST 以字号 18 与 `bar` 光标渲染

### Requirement: Live Application to Open Terminals

外观变更 MUST 应用到所有已打开的终端，MUST NOT 销毁重建终端、清空 scrollback 或中断输出订阅。字号、字体与光标样式 MUST 在运行时生效；若运行时不支持修改 scrollback 上限，该字段 MAY 只对新终端生效，但设置界面 MUST 明确提示。应用外观 MUST NOT 向 PTY 写入额外内容。

#### Scenario: Font size changes without losing scrollback

- **WHEN** 用户在有大量历史输出的终端中把字号从 14 改为 16
- **THEN** 终端 MUST 以新字号重新适配，已有 scrollback MUST 保留，输出订阅 MUST 不中断

#### Scenario: Scrollback limit applies to new terminals

- **WHEN** 用户把 scrollback 上限从 10,000 改为 5,000
- **THEN** 已打开终端 MAY 保持原上限，新建终端 MUST 使用 5,000，设置界面 MUST 说明该字段的生效范围

#### Scenario: Appearance change does not write to PTY

- **WHEN** 用户修改字号、字体、光标样式或 scrollback
- **THEN** 系统 MUST NOT 向 PTY 写入任何额外字节

### Requirement: Zoom Shortcut Persistence

工作区的 `Ctrl/Cmd+=`、`Ctrl/Cmd+-` 与 `Ctrl/Cmd+0` MUST 调整并持久化字号：前两者在 10–26 范围内增减，后者重置为默认 14。缩放 MUST 遵守与设置界面相同的范围限制，MUST NOT 只修改内存状态；重启后 MUST 恢复最后一次字号。缩放 MUST NOT 向 PTY 写入内容。

#### Scenario: Zoom survives restart

- **WHEN** 用户按两次 `Ctrl+=` 把字号从 14 调到 16 并重启应用
- **THEN** 重启后的终端 MUST 以字号 16 渲染

#### Scenario: Zoom clamps at bounds

- **WHEN** 字号已为 26 且用户继续按 `Ctrl+=`，或字号已为 10 且继续按 `Ctrl+-`
- **THEN** 字号 MUST 保持不变，不得越界

#### Scenario: Reset restores default

- **WHEN** 用户按 `Ctrl+0`
- **THEN** 字号 MUST 重置为 14 并持久化

### Requirement: Appearance Settings UI

外观分类 MUST 提供“终端外观”区块，展示当前字号、字体、光标样式与 scrollback 上限，并允许用户修改。控件 MUST 显示有效范围，保存 MUST 经受限 preload API 完成，Renderer MUST NOT 直接访问设置文件。保存失败时 MUST 显示可识别错误并保留用户输入。

#### Scenario: Edit appearance from settings

- **WHEN** 用户在外观分类修改字号与光标样式
- **THEN** 修改 MUST 经 preload API 保存并立即应用到当前终端

#### Scenario: Save failure is visible

- **WHEN** 保存外观设置失败
- **THEN** 界面 MUST 显示错误并保留用户已输入的值，不得静默回退

### Requirement: Appearance Boundary

终端外观 MUST 只影响本地渲染。字号变化导致的终端尺寸重算 MUST 继续走既有 resize 路径，不得改变 Session 身份、输出历史、Sharing 边界、MCP 能力或输出脱敏结果。

#### Scenario: Appearance does not change external output

- **WHEN** 用户修改字号或字体，同时该 Session 正在被外部客户端读取
- **THEN** 外部客户端收到的输出历史与脱敏结果 MUST 保持不变
