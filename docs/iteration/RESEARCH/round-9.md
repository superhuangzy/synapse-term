# 第 9 轮调研 · 哪条命令会执行，哪些暂时不可用

2026-12-28 查阅。用户打开命令面板，输入关键词，按方向键越过可视范围，在按 Enter 前核对目标与可用性。Windows Terminal 同样在终端上叠加列表，VS Code 的快速选择也要处理过滤、上下文和键盘焦点。CodeBuddy 提供独立对照，Codex 复核固定版本源码、原帖和本项目实测。

## 两种选择策略

### Windows Terminal 1.25.3551.0（2026-12-22）

- `Ctrl+Shift+P` 打开。动作模式过滤后选首项，上下循环并滚到当前项，Enter 派发所选动作。Esc 有输入时清空，空输入时关闭。删除 `>` 可转到命令行模式，此处只比较动作选择。[版本](https://github.com/microsoft/terminal/releases/tag/v1.25.3551.0) · [入口](https://github.com/MicrosoftDocs/terminal/blob/904b39a541d9bd3f1a1e2a7b21dce060789f2836/TerminalDocs/command-palette.md#L14-L24) · [过滤](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/CommandPalette.cpp#L961-L970) · [滚动](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/CommandPalette.cpp#L105-L122) · [按键](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/CommandPalette.cpp#L300-L349)
- 列表为单选，快捷键用主题画刷并提供辅助技术属性。配置 `name: null` 可从面板隐藏命令并保留键位。所查路径没有按权限逐项解释禁用原因的证据。[列表](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/CommandPalette.xaml#L367-L392) · [键位](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/CommandPalette.xaml#L26-L56) · [隐藏](https://github.com/MicrosoftDocs/terminal/blob/904b39a541d9bd3f1a1e2a7b21dce060789f2836/TerminalDocs/command-palette.md#L139-L151)
- 2024-09-12，Preview 1.22.2362.0 用户在 Windows 高对比度主题下用方向键或悬停时看不见快捷键。2021-08-10 另一位用户说用 NVDA 时需先按 Tab 进入列表，方向键才会读出建议。两条反馈分别涉及视觉与朗读，普通浅深色需要另测。[快捷键原帖](https://github.com/microsoft/terminal/issues/17914) · [NVDA 操作](https://github.com/microsoft/terminal/issues/7911#issuecomment-895933828)

### VS Code 1.151.1（2026-12-19）

- 桌面端用 `Ctrl/Cmd+Shift+P` 或 F1。注册到命令面板的全局项须同时满足显示条件和命令前提。条件不满足时用户看不到该项及原因。上下键带动列表滚动，Enter 接受选择，执行时的非取消错误显示命令名和错误。[版本](https://github.com/microsoft/vscode/releases/tag/1.151.1) · [入口](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/quickaccess/browser/commandsQuickAccess.ts#L273-L291) · [目录](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/quickaccess/browser/commandsQuickAccess.ts#L226-L235) · [条件](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/platform/actions/common/menuService.ts#L405-L409) · [方向键](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/platform/quickinput/browser/quickInputActions.ts#L119-L123) · [滚动](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/platform/quickinput/browser/quickInputList.ts#L1274-L1302) · [执行](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/platform/quickinput/browser/quickInputActions.ts#L212-L226) · [错误](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/platform/quickinput/browser/commandsQuickAccess.ts#L308-L317)
- 焦点行有独立前景和背景色。列表自身获焦时有 1 px 内轮廓。2025-01-03，1.97.0-insider 用户报告焦点行与相邻行仅 1.28:1。跟进问题提出边框方案，6 月合入的规则限定列表获焦。不能据此断定输入框持焦时也有该轮廓。[颜色](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/platform/theme/common/colors/quickpickColors.ts#L41-L51) · [选择器](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/platform/quickinput/browser/media/quickInput.css#L435-L438) · [原帖](https://github.com/microsoft/vscode/issues/237198) · [跟进](https://github.com/microsoft/vscode/issues/246460#issuecomment-2892493142) · [合入](https://github.com/microsoft/vscode/pull/250361)

## 本项目的判断依据

- W3C 示例让输入框保留焦点，活动后代随方向键滚入视口。WCAG 2.2 按相邻实际颜色评估必要状态标记和正常文字，阈值分别为 3:1、4.5:1，并列出非活动组件例外。为用户仍需阅读的禁用原因单独设定可读目标属于产品选择。[组合框](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-autocomplete-list/) · [非文字对比](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) · [文字对比](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- 2026-10-18 的仓库讨论关注持续可见的轮廓和状态区分，该历史议题已关闭。现行规格要求保留禁用项与原因。第 9 轮实测选中行只有浅底色变化，禁用原因对比度最低约 2.35:1。保留既有列表和可访问名称，按实际可执行性显示按键提示，可帮助用户判断下一步。[历史讨论](https://github.com/superhuangzy/synapse-term/issues/16#issuecomment-6244736054) · [现行约定](../../../openspec/specs/command-palette/spec.md) · [实测](../ROUNDS/round-9.md)

**缺口**　竞品证据来自源码、文档和报告者的特定环境。尚无本项目的误选频率、读屏实机结果或跨平台用户比较。
