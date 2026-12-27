# 需求池

## REQ-001 · 在「全部会话」找到正确的同名终端

**用户体验与可访问性 · 已交付**

第 1 轮 `identify-sessions-in-quick-switch` 已验收，见[入口与回归](FEATURES.md)。[方案决策](../../openspec/changes/archive/2026-12-28-identify-sessions-in-quick-switch/design.md) · [增量场景](../../openspec/changes/archive/2026-12-28-identify-sessions-in-quick-switch/specs/desktop-terminal/spec.md)

- 在多个同名 Shell 间工作的用户只能逐个切换核对或预先重命名。用户拿着审批卡片中的 Session ID，或想找列表中显示「终端启动失败」的项，也无法用这两条线索缩小范围。
- [本地复现](ROUNDS/round-1.md)和[同任务对照及原帖](RESEARCH/round-1.md)指向同一结果。历史[导航讨论](https://github.com/superhuangzy/synapse-term/issues/17#issuecomment-6245172337)有类似设想，轮初只有名称、终端类型和 PTY 原值能匹配。缺少误选率数据。
- 归属为 [desktop-terminal](../../openspec/specs/desktop-terminal/spec.md) 的全部会话选择，兼顾[交互反馈](../../openspec/specs/interaction-feedback/spec.md)的宽度与确认要求。用户入口见[终端工作区](../guides/terminal-workspace.md)，验证见[工作区回归矩阵](../development/testing.md)。
- 验收应在同名、同类型、同状态下让用户辨认并选择指定 ID，保住旧查询、退出项、空结果、候选消失、输入法和取消归焦。增加标识会占用窄窗空间，需实际检查。

## 已有能力与暂缓线索

- 方向键浏览、Enter 确认、Escape 取消以及新输出标记已有[工作区规格](../../openspec/specs/desktop-terminal/spec.md)，继续回归。即时预览会改变焦点和提示状态，暂缓该方案。
- 同名 Shell 可有相同目录，目录和命令也不属于现有摘要。缺少必须引入这类数据的本地证据。若用户无法凭已有线索辨认目标，再收集脱敏操作步骤。
