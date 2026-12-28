# 测试指南与验证矩阵

## 基本要求

- Vitest 覆盖单元、集成、协议、并发和安全行为；Playwright 覆盖 Mock Renderer 与条件式 Electron 场景。
- 新增行为应补充同目录回归测试（`*.test.ts` / `*.test.tsx`）；跨进程或用户流程变更应更新 `apps/desktop/e2e/`。
- 仓库未设固定覆盖率百分比，但 PR 至少应通过 `pnpm verify`；涉及界面流程时同时运行 `pnpm test:e2e`。
- 真实 Electron 验证默认跳过，设置 `SYNAPSE_TERM_ELECTRON_E2E=1` 后运行对应场景。

## 单元与集成测试

运行：

```bash
pnpm test
```

| 范围 | 主要覆盖 |
| --- | --- |
| domain | Session 状态、外部调用者、命令协议、事务与依赖方向 |
| terminal-service | PTY、SessionActor/Manager、Shell 发现、Probe、结构化/交互事务和输出边界 |
| session-runtime | Session 生命周期、环境/启动默认值、输出事件映射和公共出口 |
| mcp-runtime | MCP 工具、Sharing、审批、输入授权、脱敏、输出历史和内嵌端点 |
| test-kit | Fake TerminalBackend 和测试替身契约 |
| desktop | Composition Root、IPC adapter/preload、白名单、设置、主题、Mock API、Renderer 错误边界、批量关闭逐项结算与有界退出 |
| application-updates | 检查并发、确认过期、Session 清理、受限 IPC、Ed25519 校验和发布资产 |

### Session 生命周期

用可控制退出时机的后端覆盖同步退出、500 毫秒后退出、1,500 毫秒后迟到退出和一直没有通知。断言显式关闭立即撤销 Sharing，只有确认退出才报成功，超时可重试，迟到通知只清理一次。在仅剩一个名额时并发创建，验证最多一个成功。满额时重启终态项，分别检查成功只换一个 ID、失败保留原项与可见输出。

在隔离用户数据的 Electron 实例中，关掉最后窗口后从系统入口重新打开，核对 Session ID 不变、界面只收到重开后的输出。分别验证 Windows 无托盘时的关窗选择、macOS 激活与显式退出。完全退出后重新启动，列表应为空。另用事件替身覆盖创建或重启未结算、安装清理期间重复唤起和无活动项的路径。

## 浏览器 E2E

运行：

```bash
pnpm test:e2e
```

重点场景包括工作区、多 Session、设置和主题、Session 标签、分屏布局、Sharing、Share Text、审批卡片、外部执行状态、更新界面和窄窗口可读性。`terminal-clear-semantics.spec.ts` 通过 Mock Renderer 验证 `ESC[2J` 保留 scrollback、`ESC[3J` 清除历史，以及同一输出块内文本与清屏的顺序不倒置。

### 工作区回归矩阵

| 场景 | 验证要点 |
| --- | --- |
| 并排和拆分 | 满 20 项时把同名 B 放到 A 右侧或下方，核对原 ID、Sharing 和位置，创建和关闭次数均为零。普通拆分新建同类 Shell，空间不足或源 Shell 不可用时保持布局。 |
| 快速选择和新输出 | 两个窗格都在显示，隐藏项连续接收 1,000 段输出，仅隐藏项提示一次。上下键滚动到第 20 项，选择后提示清除。在候选或活动标签长按 Enter 不向终端写入。松开后在终端重新长按可连续输入。空结果、候选消失、合成输入均不误选。 |
| 固定入口提示 | 420×640 窗口内只让屏幕外的第 20 项连续输出。检查「全部会话」圆点、悬停和无障碍描述，总数仍为 20。再让另一项输出。筛选和取消后仍提示 2 个，查看一个后剩 1 个，关闭最后一项或重载后提示消失。 |
| 同名辨认和筛选 | 同名、同类型且 ID 末 4 位相同的项须显示不同后缀。按 ID 或中文状态筛选，核对选择和关闭的无障碍名称、确认目标及取消归焦。状态变化使候选消失后，Enter 不得误选。 |
| 取消共享 | 共享两个 Session 后互换名称，核对名称、ID 和原共享时间。再改为同名，按 Tab 核对两个按钮的 ID 后缀。按 Enter 取消第二项，检查第一项仍共享、私有项仍私有，所有本地终端保留。设置和共享窗口双击只提交一次，等待中禁用且可读，失败可重试。成功后服务状态刷新失败仍移除目标。 |
| Share Text | 核对预览与复制内容一致，按状态查询、观察、普通执行和交互启动的顺序展示。只读核对止于观察，两种启动均使用观察返回的执行上下文 ID，冲突后重新观察。浅深色的 600px 高窗口均可用键盘进入预览，复制与取消共享按钮完整可见。 |
| 视图连续性 | 首行标记后独立重绘同一行 4,097 次，换绑、拆分和收起后仍可查找到标记，阅读位置保留。核对早到首帧、隐藏期输出、单次订阅和关闭释放。 |
| 查找和焦点 | 两窗格同词，焦点窗格有三处匹配。正反翻页核对序号、选区和总数。改词、切换和重开不重播。搜索时叠加「全部会话」，长按 Escape 只关闭列表，原命中位置保留，PTY 零写入。搜索打开后点回终端，第一次 Escape 只关搜索。空窗格内输入不得写入上一 Session。 |
| 折叠后的焦点 | 左侧为 A，右上和右下为 B、C。关闭 C 后只向 B 写入首键，反向关闭 B 时只向 C 写入。接管区域有嵌套分屏时，逐层聚焦左侧或上方。空窗格接焦时聚焦「收起空窗格」，普通字符零写入。仅关闭 Session 后仍保留空窗格，收起后再交接焦点。取消或失败时保留绑定和原焦点，最后一项关闭后回到单窗格空状态。 |
| 按钮与弹层交接 | 长按 Enter 收起、拆分或打开确认框，重复事件不得写入终端或触发下一项操作。关闭窗格或取消共享失败时，先处理错误，再聚焦仍待决的审批卡片。核对原截止时间、超时移除、裁决防连点和共享信息窗口归焦。 |
| Shell 重检 | 模拟空结果、重试、乱序、取消和失败，核对名称和当前有效选择保留。仅手动创建成功才更新当前窗口记忆，拆分、重启不覆盖。 |
| 窄窗与操作反馈 | 浅色、5 个 Session 下，在 420×640 视口检查全部会话左右边界。在 1280×720 点击「中断」中心，核对只写入一次中断，窗格数不变。补测浅深色的键盘焦点、悬停对比度和禁用样式。 |

在实际平台另验 macOS 分屏预设、输入法选词、剪贴板、非美式键盘和 Windows 系统按钮占位。分别记录运行环境和未测项，浏览器替身不能验证系统级按键和原生窗口行为。

## 真实 Electron MCP

```bash
SYNAPSE_TERM_ELECTRON_E2E=1 pnpm test:e2e apps/desktop/e2e/electron-mcp-access.spec.ts
```

该场景验证：

- 内嵌 MCP Server 的回环地址、端口和 Bearer Token 鉴权；
- 八个 `synapse_*` 工具、首次执行指引、输出游标和执行上下文校验；
- 结构化命令、交互事务、有限输入授权、审批超时/拒绝、Token 吊销和输出脱敏；
- 外部执行期间本地终端保持可见和可交互。

## 真实 Electron 分屏

```bash
SYNAPSE_TERM_ELECTRON_E2E=1 pnpm test:e2e apps/desktop/e2e/electron-split-pane.spec.ts
```

该场景在真实 Electron 与 PTY 中验证新建 Session、向右/向下拆分、点击与方向键焦点、关闭窗格确认、嵌套分屏折叠后的首行命令去向，以及应用重启后回到单窗格空状态。

## 打包冒烟

```bash
pnpm build
pnpm smoke:packaged-desktop <packaged-app>
```

打包冒烟检查真实 PTY、更新 preload API、运行版本、自动检查偏好、`mcp:approval` 订阅通道，并断言应用在 15 秒内正常退出。开发态可用同一脚本验证窗口、preload API、审批通道与有界退出（跳过打包态更新检查）：

```bash
pnpm build
node scripts/smoke-packaged-desktop.mjs --dev
```

Windows 安装器测试使用 `pnpm test:installer`；跨版本升级必须传入更高版本的 `-UpgradeSetupPath`，同版本覆盖不能称为跨版本升级。

macOS CI 使用独立测试密钥构建 helper/framework，检查架构、ad-hoc 签名和 Sparkle 签名工具互操作。浏览器 E2E 或 CI 编译不能替代 Gatekeeper、系统权限和真实 A 到 B 更新验收；验收清单见[发布与更新验收](../maintainers/release-validation.md)。
