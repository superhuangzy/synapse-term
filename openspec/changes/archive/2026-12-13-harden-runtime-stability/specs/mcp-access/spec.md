## ADDED Requirements

### Requirement: Approval Queue Delivery Guarantee

审批队列 MUST 保证每一项待审批调用至少向已挂载的 Renderer 投递一次。Renderer 对某项作出裁决或关闭该项时 MUST 只清除该请求 ID 对应的状态；MUST NOT 清除 Main 已推送的下一条审批请求。队列项在裁决后 MUST 推进到下一项并保持可见，不得静默丢失后仅依赖 60 秒超时。

#### Scenario: Deciding one card does not drop the next

- **WHEN** 队列中存在两项审批，用户裁决第一项，且 Main 在裁决响应到达 Renderer 之前已推送第二项
- **THEN** 第二项 MUST 保持为当前卡片并继续显示倒计时，不得被裁决后的状态清理抹掉

#### Scenario: Each queued approval is shown at least once

- **WHEN** 多个高危调用依次进入审批队列
- **THEN** 每一项 MUST 至少展示一次；未展示的项不得因前一项的裁决、拒绝或超时而跳过

#### Scenario: Renderer reload restores the current card

- **WHEN** 审批卡片展示期间 Renderer 重载或窗口重新挂载
- **THEN** 新挂载的 Renderer MUST 通过受限 preload API 拉取并展示当前挂起项，队列顺序不因重载改变
