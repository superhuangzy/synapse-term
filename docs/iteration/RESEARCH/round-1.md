# 第 1 轮调研 · 从同名 Shell 中找回目标 Session

设想同一目录下的三个同名本机 Shell 分别运行服务、构建监听器和编辑器。开发者用键盘找回监听构建的 Session，进入前能看出或听出差别，拿不准时可取消并回到原处。[场景来源见下文 #20233](https://github.com/microsoft/terminal/issues/20233)

## 产品事实

对照范围为本机用户操作自己窗口里的已有终端。两款产品的切换流程均未列出额外授权步骤。下列日期按版本发布日和原帖发表日记录。

**Windows Terminal Preview 1.26.2734.0**（发布 2026-10-02，访问 2026-12-28）。选取与取消问题原帖一致的版本。[发行说明](https://github.com/microsoft/terminal/releases/tag/v1.26.2734.0)

- 先给 `tabSearch` 绑定快捷键，用它搜索当前窗口的标签。按标题筛选，↑↓ 移动时即切换预览，Enter 确认。无匹配时有提示，Esc 先清空查询，查询为空时才关闭。[快捷键说明，文档标注 2024-05-08，访问 2026-12-28](https://github.com/MicrosoftDocs/terminal/blob/5b3d5ebdf35b2c5a73f6e8565ad0d8fc9e74a942/TerminalDocs/customize-settings/actions.md#L560-L574) · [入口](https://github.com/microsoft/terminal/blob/7ef420cb8a27363fe218d1b5b07764b2c25acc7c/src/cascadia/TerminalApp/AppActionHandlers.cpp#L844-L852) · [预览](https://github.com/microsoft/terminal/blob/7ef420cb8a27363fe218d1b5b07764b2c25acc7c/src/cascadia/TerminalApp/CommandPalette.cpp#L222-L230) · [按键](https://github.com/microsoft/terminal/blob/7ef420cb8a27363fe218d1b5b07764b2c25acc7c/src/cascadia/TerminalApp/CommandPalette.cpp#L300-L352) · [匹配数与空结果](https://github.com/microsoft/terminal/blob/7ef420cb8a27363fe218d1b5b07764b2c25acc7c/src/cascadia/TerminalApp/CommandPalette.cpp#L968-L981)
- 候选可以显示进度和响铃。无障碍名称和选中项通知只包含标题。[名称](https://github.com/microsoft/terminal/blob/7ef420cb8a27363fe218d1b5b07764b2c25acc7c/src/cascadia/TerminalApp/CommandPaletteItems.h#L117-L134) · [筛选](https://github.com/microsoft/terminal/blob/7ef420cb8a27363fe218d1b5b07764b2c25acc7c/src/cascadia/TerminalApp/FilteredCommand.cpp#L78-L90) · [状态](https://github.com/microsoft/terminal/blob/7ef420cb8a27363fe218d1b5b07764b2c25acc7c/src/cascadia/TerminalApp/CommandPalette.xaml#L185-L245) · [通知](https://github.com/microsoft/terminal/blob/7ef420cb8a27363fe218d1b5b07764b2c25acc7c/src/cascadia/TerminalApp/CommandPalette.cpp#L608-L633)

**VS Code 1.151.1**（发布 2026-12-19，访问 2026-12-28）。[发行记录](https://github.com/microsoft/vscode/releases/tag/1.151.1)

- 窗口支持终端进程或已创建终端时，执行 `Switch Active Terminal`，或在快速打开中输入 `term` 加空格。候选按面板和编辑器分组，按序号、组内编号（如 `2.1`）或标题模糊匹配。描述会进入无障碍名称，仅出现在描述中的词无法搜到。[入口条件](https://github.com/microsoft/vscode/blob/5333c1dd678257d8b3d71cbd683e0923ad2d3d0d/src/vs/workbench/contrib/terminalContrib/quickAccess/browser/terminal.quickAccess.contribution.ts#L23-L40) · [候选与搜索](https://github.com/microsoft/vscode/blob/5333c1dd678257d8b3d71cbd683e0923ad2d3d0d/src/vs/workbench/contrib/terminalContrib/quickAccess/browser/terminalQuickAccess.ts#L25-L109) · [名称](https://github.com/microsoft/vscode/blob/5333c1dd678257d8b3d71cbd683e0923ad2d3d0d/src/vs/platform/quickinput/browser/quickInputList.ts#L96-L111)
- ↑↓ 浏览，Enter 激活所选终端。即使现有终端全部被滤掉，仍列出两个新建动作。可删改查询，或按 Esc 退出，焦点仍在选择器内时尝试回到原控件。[新建与激活](https://github.com/microsoft/vscode/blob/5333c1dd678257d8b3d71cbd683e0923ad2d3d0d/src/vs/workbench/contrib/terminalContrib/quickAccess/browser/terminalQuickAccess.ts#L72-L142) · [按键](https://github.com/microsoft/vscode/blob/5333c1dd678257d8b3d71cbd683e0923ad2d3d0d/src/vs/platform/quickinput/browser/quickInputActions.ts#L119-L262) · [焦点恢复](https://github.com/microsoft/vscode/blob/5333c1dd678257d8b3d71cbd683e0923ad2d3d0d/src/vs/platform/quickinput/browser/quickInputController.ts#L929-L941)

## 一手反馈与分歧

- **Windows Terminal，版本未报**（发帖 2026-05-15，访问 2026-12-28）。peterdanwan 的三个结果都显示 `/c`，得逐个切入确认。他提到逐个改名或配色要提前准备，临时新增终端时很难坚持。维护者问能否按顺序辨认，作者回应即使记得位置也得在纵向列表里数行。[原帖 #20233](https://github.com/microsoft/terminal/issues/20233) · [追问](https://github.com/microsoft/terminal/issues/20233#issuecomment-4463829494) · [作者回复](https://github.com/microsoft/terminal/issues/20233#issuecomment-4464320382)
- **Windows Terminal Preview 1.26.2734.0**（发帖 2026-11-05，访问 2026-12-28）。carlitorendon 从第 3 项打开搜索即跳到第 1 项，Esc 后仍停在预览项。他希望只看一眼就退出时能回到原位置。[原帖 #20892](https://github.com/microsoft/terminal/issues/20892)
- **VS Code，版本未报**（发帖 2024-07-31，访问 2026-12-28）。qbuache 在三个不同父目录下都看到 `bash Common`，完整路径又经常溢出，希望看到上一级目录。该反馈来自终端标签。[原帖 #224373](https://github.com/microsoft/vscode/issues/224373)
- **Windows Terminal 1.4.3243.0**（发帖 2020-12-03，访问 2026-12-28）。Chandresh1007 的无障碍测试记录显示，切换多个 PowerShell 标签时，讲述人重复相同名称，难以确认当前目标。该记录仅覆盖旧版标签导航。[原帖 #8473](https://github.com/microsoft/terminal/issues/8473)

## 首轮推断与证据缺口

- 记得位置的人可以用编号缩小范围，只记得任务的人还需要可读线索。值得验证用户能否凭已有标识的可辨部分找回目标，特别是多个同名 Session 都隐藏且都有新输出时。新输出提示仅表示隐藏期间收到输出。本机切换无需 Sharing。[领域边界](../../../CONTEXT.md)
- 首轮可观察用户能否搜到所见或所听的差异，空结果能否改搜，确认后输入是否落在目标 Session，取消后输入是否仍落在原 Session。W3C 指出过长或开头重复的名称会拖慢辨认，组合框允许浏览后按 Esc 保留原选择。[WAI-ARIA APG 1.2，发布 2021-11-29，访问 2026-12-28](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/#Listbox) · [组合框](https://www.w3.org/TR/2021/NOTE-wai-aria-practices-1.2-20211129/#combobox)

原帖可证明障碍存在，不能估算误选率。缺少 Synapse Term 用户对编号、标识片段和状态的偏好数据，也缺少两款对照版本及本产品的读屏实测。
