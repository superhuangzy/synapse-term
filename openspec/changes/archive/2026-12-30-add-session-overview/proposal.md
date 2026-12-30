## Why

REQ-011 的浏览器复现中，20 个 Session 有两项后台输出，现有「全部会话」无法按新输出或 Sharing 元数据筛选，明确选择后列表又关闭。用户希望在当前终端工作时持续观察其他项，定位并处理目标后继续观察。[研究与反证](../../../../docs/iteration/RESEARCH/round-12.md)同时表明历史导航优先保留终端宽度，本次必须保留默认布局。

## What Changes

- 从现有「全部会话」提供显式打开会话总览的操作。总览默认关闭，与顶部标签和快速切换共存，选择 Session 后仍保持打开。
- 总览组合全部、新输出、已共享、运行中、已结束筛选与现有名称、类型、状态和 ID 查询，按创建顺序呈现数量、状态及同名 ID 线索。
- 复用按 ID 切换和会话菜单，继续使用现有重命名、Sharing、并排及关闭流程。打开菜单或浏览候选不切换 Session、不清除新输出提示。
- 宽窗在侧边呈现，窄窗转为终端上方的有限高度区域，可随时关闭。查询、候选与普通键盘输入不得误投后台 PTY。
- 总览及筛选状态只存在于当前 Renderer 内存。关闭总览后重新打开恢复全部和空查询，新窗口默认关闭。

## Capabilities

### New Capabilities

无。复用现有桌面工作区能力。

### Modified Capabilities

- `desktop-terminal` 增加可选总览、元数据筛选、明确目标操作及响应式和键盘约束。

## Impact

仅修改 Desktop Renderer 的 App 装配、会话列表、工作区入口和快捷键捕获，复用既有 SessionSummary、新输出集合、Sharing 集合和菜单回调。保持 TerminalWorkspaceProvider 与终端实例挂载，受限 preload、Main、runtime packages、公共 API、依赖和锁文件不变。

同步终端工作区指南、测试矩阵和适用的架构职责。无需新领域词条或 ADR，这是一项可撤回的显示选择。通过组件交互、App 公共事件与 API 回调、浏览器 E2E 和适用的真实 Electron 专项验证，保留 Linux 对正式平台 Shell 发现和容器 namespace 的验证限制。
