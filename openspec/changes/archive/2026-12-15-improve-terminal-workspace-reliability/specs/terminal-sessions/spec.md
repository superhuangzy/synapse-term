# Spec Delta

## ADDED Requirements

### Requirement: Close outcome and late exit

显式请求终止 Session 时，系统 MUST 立即使原 Sharing 失效。成功关闭须有退出证据，等待超时 MUST 返回可识别的未确认结果，保留后续退出处理及重试能力。重复通知不得重复清理。

#### Scenario: Exit is confirmed in time

- **WHEN** PTY 同步退出或在等待期限内发出退出通知
- **THEN** 关闭成功，目标从列表移除，相关 Sharing 与审批只清理一次

#### Scenario: Exit is delayed or never confirmed

- **WHEN** 等待到期时仍没有退出证据
- **THEN** 关闭不得报告成功，用户可重试，原 Sharing 不再有效
- **AND** 若后续收到退出通知，目标不得继续显示运行中，后续移除不得重复触发清理

### Requirement: Atomic Session capacity and restart

创建与重新启动 MUST 共同遵守容量上限。重新启动只能替换用户选定的已退出、失败或中断项，成功后使用新 ID，不继承原 Sharing。失败时旧项及其可见输出 MUST 保留。

#### Scenario: Concurrent creates at the limit

- **WHEN** 只剩一个空位且两个创建请求同时到达
- **THEN** 最多一个成功，另一项收到明确的资源限制反馈，创建失败后空位仍可使用

#### Scenario: Restart at capacity

- **WHEN** 已达上限，用户重新启动已退出的 Session
- **THEN** 成功时原位置仅保留一个新 Session，其他项不变，不需要用户先删除任何条目
- **AND** 目标缺失、仍在运行、已被另一请求替换或新进程启动失败时，不得误删旧项或创建重复项

### Requirement: Resize on reattachment

终端重新连接时，已成功应用的相同行列 MUST 保持不变，避免多余调整触发输出重绘。实际尺寸变化和上次未成功的尺寸调整仍须送达 PTY。

#### Scenario: Reopen at the same size

- **WHEN** 终端界面在相同行列下重新订阅，Shell 没有主动重绘
- **THEN** 应用不额外触发相同尺寸的重绘，重新订阅之后的新输出可以正常显示

#### Scenario: Terminal font loads after reattachment

- **WHEN** 同尺寸窗口重新订阅活动 Session 时，终端字体仍在加载
- **THEN** 实时输出继续按序送达，首次上报的 PTY 尺寸依据当前可见窗格和已就绪的终端字形计算，避免临时字格引起额外重绘
- **AND** 字体不可用或加载失败时仍可用回退字体显示并适配终端。视图隐藏、换绑或卸载后，迟到的测量结果不会调整原 Session，也不抢走等待期间移至标签、搜索框或弹窗的焦点。后续真实尺寸变化仍可生效

#### Scenario: Retry a failed resize

- **WHEN** 首次调整到新尺寸失败后再次请求同样的行列
- **THEN** 可以重试。成功调整时 PTY 主动发出的实时输出仍完整送达，不按文字内容过滤

### Requirement: Environment probe recovery

当前 PTY 环境验证 MUST 对诊断写失败及时收尾。被暂缓的可见内容在释放时 MUST 有独立递增的显示序号，不增加协议输出或向外暴露探针。

#### Scenario: Release pending echo after timeout

- **WHEN** 同一块中正常前缀已显示，疑似回显的后缀在超时或替换探针时才确定需要显示
- **THEN** 按序号去重的终端仍按原顺序收到全部可见文字且仅一次，外部输出没有重复片段

#### Scenario: Diagnostic write throws

- **WHEN** 诊断写入被后端拒绝或抛错
- **THEN** 本次验证立即以只观察和写入被拒绝的结果结束，不等待超时，不遗留异步异常，后续可重新验证
