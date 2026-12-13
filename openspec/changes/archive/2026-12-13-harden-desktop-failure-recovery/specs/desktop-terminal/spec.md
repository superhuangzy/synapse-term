## ADDED Requirements

### Requirement: Renderer Crash Recovery

Renderer MUST 在顶层提供错误边界。任一工作区组件在渲染或生命周期中抛出异常时，系统 MUST 展示可识别的恢复界面，提供“重新加载”操作，并记录错误信息；MUST NOT 让整个窗口停留在白屏。重新加载后 MUST 重新挂载工作区并通过 preload API 重新订阅 Session 与 MCP 事件；Main 持有的 PTY 与 Session MUST 保持运行。

#### Scenario: Component error shows recovery UI

- **WHEN** 工作区某个组件在渲染时抛出异常
- **THEN** 窗口 MUST 显示包含错误说明与“重新加载”按钮的恢复界面，不得整窗白屏

#### Scenario: Reload reconnects without killing sessions

- **WHEN** 用户在恢复界面点击“重新加载”
- **THEN** Renderer MUST 重新挂载并重新订阅 Session 与 MCP 事件，Main 中的 PTY 与 Session MUST 继续运行

#### Scenario: Error is recorded

- **WHEN** 错误边界捕获异常
- **THEN** 系统 MUST 记录可诊断的错误信息，不得静默吞掉

### Requirement: Partial Batch Close Recovery

批量关闭（全部、左侧、右侧）MUST 逐项结算每个 Session 的关闭结果。成功关闭的 Session MUST 立即从标签栏与全部会话列表移除；关闭失败的 Session MUST 保留并展示可识别错误。MUST NOT 因单项失败把已成功关闭的 Session 留在列表，也 MUST NOT 把失败项当作已关闭。

#### Scenario: One close fails during close-all

- **WHEN** 用户确认关闭全部会话，其中一个 Session 关闭失败
- **THEN** 其余成功关闭的 Session MUST 从列表移除，失败项 MUST 保留并显示错误，工作区不得留下已关闭会话的死标签

#### Scenario: One close fails during range close

- **WHEN** 用户关闭左侧或右侧全部会话，其中一个 Session 关闭失败
- **THEN** 成功项 MUST 移除，失败项 MUST 保留并显示错误，活动 Session 的选择 MUST 与剩余列表一致

### Requirement: Terminal Clear Sequence Semantics

终端输出处理 MUST 区分 `ESC[2J` 与 `ESC[3J`：`ESC[2J` MUST 只清除当前屏幕内容并保留 scrollback；`ESC[3J` MAY 清除滚动历史。清屏 MUST 由终端解析器按到达顺序处理，MUST NOT 在写入前额外调用会清空缓冲区或强制滚动到顶部的操作。

#### Scenario: 2J preserves scrollback

- **WHEN** 终端收到包含 `ESC[2J` 的输出块且此前已有大量滚动历史
- **THEN** 当前屏幕 MUST 被清除，scrollback MUST 保留，用户仍可向上滚动查看历史

#### Scenario: 3J may clear scrollback

- **WHEN** 终端收到包含 `ESC[3J` 的输出块
- **THEN** 系统 MAY 清除滚动历史，且不得影响后续输出顺序

#### Scenario: Clear does not reorder writes

- **WHEN** 一个输出块同时包含普通文本与清屏序列
- **THEN** 文本与清屏 MUST 按原始字节顺序生效，不得出现先清屏后写入前序文本的顺序倒置

#### Scenario: User scroll position is not hijacked

- **WHEN** 用户正在向上查看历史且终端收到 `ESC[2J`
- **THEN** 系统 MUST NOT 强制把滚动位置拉回顶部；仅 `ESC[3J` 或用户显式操作可以改变历史位置
