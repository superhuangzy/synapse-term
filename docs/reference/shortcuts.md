# 快捷键参考

表中的 `Ctrl/Cmd` 在 macOS 上使用 `Cmd`，在 Windows 和 Linux 上使用 `Ctrl`。其他组合按字面理解。工作区处理过的按键不会再发给终端。输入法正在组字或选词时，方向键、`Enter` 和 `Escape` 留给输入法。

## 工作区

| 操作 | 快捷键 |
| --- | --- |
| 新建会话 | `Ctrl/Cmd+T` |
| 打开「全部会话」 | `Ctrl/Cmd+Shift+O` |
| 关闭当前会话 | `Ctrl/Cmd+W` |
| 向右拆分焦点窗格 | `Ctrl/Cmd+Shift+D` |
| 向下拆分焦点窗格 | `Ctrl/Cmd+Shift+E` |
| 按方向移动窗格焦点 | `Ctrl/Cmd+Alt+Arrow` |
| 切换到下一个会话 | `Ctrl+Tab` |
| 切换到上一个会话 | `Ctrl+Shift+Tab` |
| 切换到第 1 到第 9 个会话 | `Ctrl/Cmd+1…9` |

`Ctrl+Tab` 和 `Ctrl+Shift+Tab` 按标签顺序循环切换。焦点在空窗格时，前者选第一个会话，后者选最后一个。仅有一个会话时，两者都能从空窗格选回它。命令面板里的「下一个会话」和「上一个会话」遵循相同顺序。

在「全部会话」的搜索框中，`ArrowUp` / `ArrowDown` 移动候选，`Enter` 切换，`Escape` 关闭并返回活动标签。没有活动标签时返回「全部会话」按钮。用方向键浏览候选不会切换当前 Session。

### macOS 可选分屏键位

在[分屏快捷键设置](settings.md#分屏快捷键仅-macos)中开启「使用 iTerm2 分屏快捷键」后，只有以下两项改变。

| 操作 | 默认键位 | iTerm2 分屏键位 |
| --- | --- | --- |
| 向右拆分窗格 | `Cmd+Shift+D` | `Cmd+D` |
| 向下拆分窗格 | `Cmd+Shift+E` | `Cmd+Shift+D` |

开启后 `Cmd+Shift+D` 从向右改为向下。方向聚焦仍用 `Cmd+Option+方向键`，查找仍用 `Cmd+F`。macOS 终端收到的 `Ctrl+F`、`Ctrl+T`、`Ctrl+W` 和 `Ctrl+3` 到 `Ctrl+8` 交给当前终端程序处理。其他平台的 `Ctrl+D` 同样保留终端用途。

## 终端

| 操作 | 快捷键 |
| --- | --- |
| 搜索焦点窗格的终端输出 | `Ctrl/Cmd+F` |
| 在搜索框中查找下一项或上一项 | `Enter` / `Shift+Enter` |
| 关闭搜索并返回终端 | `Escape` |
| 放大终端字号 | `Ctrl/Cmd+=` |
| 缩小终端字号 | `Ctrl/Cmd+-` |
| 重置终端字号 | `Ctrl/Cmd+0` |

终端内的选择、复制、粘贴和滚动由 xterm 自身处理，不属于应用全局快捷键。

## 关闭确认

确认框默认聚焦「取消」。`Tab` 和 `Shift+Tab` 在框内移动。提交前可按 `Escape` 取消。提交后等待结果，按键不会重复提交或中途撤销操作。

## 命令面板

| 操作 | 快捷键 |
| --- | --- |
| 打开或关闭命令面板 | `Ctrl/Cmd+Shift+P` |
| 在命令之间移动选择 | `ArrowUp` / `ArrowDown` |
| 执行当前命令 | `Enter` |
| 关闭命令面板并回到终端 | `Escape` |

没有活动 Session 时，关闭当前会话、重命名和搜索终端等命令会显示为禁用并说明原因。存在可切换的目标时，仍可执行「下一个会话」和「上一个会话」。

## 设置

| 操作 | 快捷键 |
| --- | --- |
| 打开设置；在设置页内再次按下返回工作区 | `Ctrl/Cmd+,` |

## 相关页面

- [使用终端工作区](../guides/terminal-workspace.md)
- [设置参考](settings.md)
