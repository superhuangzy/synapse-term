# 第 10 轮调研 · 取消命令面板后在哪里继续输入

2026-12-28。键盘用户在终端或设置中临时查命令，想取消后接着操作。比较同类终端与带集成终端的编辑器，核对键盘、点外部、原控件消失和执行命令后的差异。都是前台应用交互，只需普通用户权限。

## Windows Terminal 1.25.3551.0（2026-12-22）

切换操作翻转面板可见性。按 Esc 时有搜索词先清空，空搜索才关闭。按到面板外的根区域也会关闭。收起后页面调用活动标签聚焦逻辑。选择普通命令则先关闭再派发动作。[版本](https://github.com/microsoft/terminal/releases/tag/v1.25.3551.0) · [切换](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/AppActionHandlers.cpp#L651-L662) · [Esc](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/CommandPalette.cpp#L338-L350) · [外部点击](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/CommandPalette.cpp#L437-L451) · [关闭回调](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/TerminalPage.cpp#L2161-L2169) · [活动标签](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/TerminalPage.cpp#L4367-L4371) · [执行](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/CommandPalette.cpp#L785-L799)

Don-Vito 2020-11-21 报告，打开标签或关闭菜单可能让面板留在屏幕上却无法键入，只得用鼠标关闭。原帖描述历史失焦路径。[用户原帖 #8355](https://github.com/microsoft/terminal/issues/8355)

## VS Code 1.151.1（2026-12-19）

`Ctrl/Cmd+Shift+P` 请求显示命令，复用相同提供者的选择器。Esc 隐藏输入。打开时记住原焦点，关闭时若焦点仍在面板内，尝试回原元素，失去布局时上溯父元素，必要时调用容器的归焦方法。点击其他地方已转移焦点时跳过恢复。[版本](https://github.com/microsoft/vscode/releases/tag/1.151.1) · [入口](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/quickaccess/browser/commandsQuickAccess.ts#L270-L290) · [同前缀](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/platform/quickinput/browser/quickAccess.ts#L61-L77) · [Esc](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/platform/quickinput/browser/quickInputActions.ts#L256-L263) · [记录焦点与失焦](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/platform/quickinput/browser/quickInputController.ts#L368-L381) · [恢复](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/platform/quickinput/browser/quickInputController.ts#L895-L941)

octref 2016-08-31 在 1.5.0 从终端打开命令面板，Esc 后误回编辑器。a-stewart 2023-09-07 提到切到浏览器复制时输入框消失，关掉失焦自动关闭又失去点外部取消的便利。[用户原帖 #11264](https://github.com/microsoft/vscode/issues/11264) · [用户原帖 #192401](https://github.com/microsoft/vscode/issues/192401)

## 本项目的判断依据

W3C 建议关闭模态对话框时通常回到调用控件，控件消失时选择符合操作顺序的位置。项目设置决议要求分类导航保留焦点，取消草稿确认回到编辑上下文。命令面板在工作区按 Esc 有明确的终端目标。[W3C APG，2026-12-28 查阅](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) · [设置决议](https://github.com/superhuangzy/synapse-term/issues/19#issuecomment-6266323884) · [命令面板](../../../openspec/specs/command-palette/spec.md)

本项目 Windows Chromium 151 生产预览中，取消后设置输入和分类丢焦，工作区点击遮罩丢失下一字符。由此推断，设置适合回原控件，工作区适合沿用当前窗格。原输入失效与零会话需要可见的后备目标。竞品设置页光标、同一键位实际覆盖及读屏反馈尚缺实机证据。[本轮复现](../ROUNDS/round-10.md)
