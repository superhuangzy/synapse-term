# Spec Delta

## ADDED Requirements

### Requirement: Progress and continuity of observed pages

外部观察 MUST 保留 1 到 65536 字节的页长输入范围、完整的 UTF-8 字符和当前 Sharing 输出边界。存在下页时，成功返回的前向页须推进游标。退格重绘不得令未变前缀的已读内容错位重读。

#### Scenario: Budget cannot hold a whole character

- **WHEN** 下一字符为汉字而页长为 2 字节，或尾部观察的最后一个字符为四字节字符而页长为 3 字节
- **THEN** 调用方获得明确的页长不足与调大 `maxBytes` 指引，不超出预算、不拆字、不返回可无限重复的成功空页
- **AND** 足够容纳下一个完整字符时仍按正常规则分页，空历史仍可正常观察

#### Scenario: Resume from an unchanged prefix

- **WHEN** 已可读内容为 `abc`，调用方先读 `ab`，随后退格改写最后一个字符为 `Z`
- **THEN** 从未变前缀末尾继续只读到 `Z`，从头读到 `abZ`，没有重复的 `b`
- **AND** 旧位置无法可靠续读时明确提示重新观察。实际越过保留窗口时仍报告 `historyTruncated` 和最早可读游标

### Requirement: Sharing dialog explains first observation

Sharing 对话框 MUST 分别呈现共享状态、服务运行状态与当前审批模式，并说明如何仅通过观察验证首次连接。关闭信息窗口与取消共享须有不同的可访问名称和操作后果。

#### Scenario: Verify without executing a command externally

- **WHEN** 用户打开已共享 Session 的信息窗口
- **THEN** 界面说明可由用户在 Sharing 后本地产生无敏感内容的示例输出，外部客户端先调用 `synapse_status` 再调用 `synapse_observe` 核对
- **AND** 不自动产生终端输入、不改变模式，不向 Share Text 写入真实 Token。读取模式失败时显示未知，不改变已共享事实或服务未运行提示

#### Scenario: Close information or stop Sharing

- **WHEN** 用户在 600 像素高的窗口查看共享信息
- **THEN** 两种复制动作和取消共享均可见可操作，Escape 或关闭信息窗口后保持共享，只有选择取消共享才撤销并清除徽标
