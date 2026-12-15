# Proposal

## Why

用户切换或拆分窗格后可能丢失仍在滚动范围内的文字，关闭 Windows 最后一个窗口还会终止活动 Session。多任务工作流中，输入焦点、按钮反馈、外部观察结果和实际操作对象也可能不一致，需要在扩展快捷操作之前明确这些行为及其回归边界。

## What Changes

- 遵循 ADR-0004，保留活动 Session 的关窗重开路径和显式退出入口。明确关闭超时、满额重启、探针失败及延迟显示输出的结果。
- 保持同一界面内跨窗格的终端内容与阅读位置。修复查找翻页、焦点、中文输入法、确认框、分屏尺寸、窄窗布局及浅深色操作反馈。
- 支持已有 Session 并排显示、空窗格收起、隐藏 Session 新输出提示、全键盘快速切换、macOS 可选 iTerm2 分屏键位、新建时重新检测和在当前窗口记住上次成功手选的 Shell。
- 在 Sharing 对话框区分关窗和取消共享，展示审批模式与首次只读核对步骤。修复外部观察分页、真实工具入口错误指引和单次请求取消时的待审批清理。
- 让设置写入失败保留最后成功状态，配色编辑器反映生效值，更新检查冷却可见。先验证原报告中的条件性问题，仅对确认的失败路径修改行为。

## Capabilities

### New Capabilities

无。新增交互分别归入现有工作区、窗格与设置能力。

### Modified Capabilities

- `terminal-sessions` 补充关闭超时、满额重启和探针事件约束。
- `desktop-runtime-assurance` 明确最后关窗后的重开、显式退出和受限重启能力。
- `desktop-terminal` 增加 Shell 重新检测、快速切换、新输出提示、终端连续性及输入路由要求。
- `split-pane-layout` 增加已有 Session 并排、空窗格收起、分屏空间限制和焦点一致性要求。
- `interaction-feedback` 补充键盘确认、操作目标、窄窗浮层与控件状态要求。
- `settings-workspace` 增加可选分屏键位、生效设置一致性和检查更新冷却反馈。
- `mcp-session-sharing` 补充观察分页的连续性、Sharing 引导和撤销反馈。
- `mcp-access` 补充工具入口错误与单请求取消行为。

## Impact

- `apps/desktop` 的 Main、preload、共享契约、Renderer 和测试替身同步增加受限重启入口与必要的本机状态。通用偏好兼容旧设置，默认快捷键不改变。重开只重新订阅实时输出。
- `packages/terminal-service`、`packages/session-runtime` 与 `packages/mcp-runtime` 通过公共接口收敛 Session 生命周期、探针事件和外部调用。保留八个 MCP 工具、显式 Sharing、审批模式及脱敏边界。
- 已知实现差异包括非 macOS 最后关窗自动退出、源 Shell 不可用时拆分回退其他类型，以及默认主题按钮对比度低于规格。按已生效约束修复，保留 `add-github-app-updates` 和 `add-terminal-file-transfer-and-status` 两项未完成规划。新增独立要求避免覆盖其增量条目。
- 同步使用指南、快捷键和工具参考、架构与测试矩阵。先以失败用例核对入口，再做单元、模拟界面、真实 Electron 与适用平台验收。保留无法实测的环境限制。
