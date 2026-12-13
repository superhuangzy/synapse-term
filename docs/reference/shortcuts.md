# 快捷键参考

本文列出工作区、终端、命令面板与设置页的键盘快捷键。`Ctrl/Cmd` 表示 macOS 使用 `Cmd`，Windows 与 Linux 使用 `Ctrl`；其他组合按字面理解。快捷键由工作区统一处理，终端聚焦时同样生效，也不会向 PTY 写入内容。

## 工作区

| 操作 | 快捷键 |
| --- | --- |
| 新建会话 | `Ctrl/Cmd+T` |
| 关闭当前会话 | `Ctrl/Cmd+W` |
| 向右拆分焦点窗格 | `Ctrl/Cmd+Shift+D` |
| 向下拆分焦点窗格 | `Ctrl/Cmd+Shift+E` |
| 按方向移动窗格焦点 | `Ctrl/Cmd+Alt+Arrow` |
| 切换到下一个会话 | `Ctrl+Tab` |
| 切换到上一个会话 | `Ctrl+Shift+Tab` |
| 切换到第 1 到第 9 个会话 | `Ctrl/Cmd+1…9` |

## 终端

| 操作 | 快捷键 |
| --- | --- |
| 搜索终端输出 | `Ctrl/Cmd+F` |
| 放大终端字号 | `Ctrl/Cmd+=` |
| 缩小终端字号 | `Ctrl/Cmd+-` |
| 重置终端字号 | `Ctrl/Cmd+0` |

终端内的选择、复制、粘贴和滚动由 xterm 自身处理，不属于应用全局快捷键。

## 命令面板

| 操作 | 快捷键 |
| --- | --- |
| 打开或关闭命令面板 | `Ctrl/Cmd+Shift+P` |
| 在命令之间移动选择 | `ArrowUp` / `ArrowDown` |
| 执行当前命令 | `Enter` |
| 关闭命令面板并回到终端 | `Escape` |

命令面板列出工作区常用命令，没有活动 Session 时相关命令会显示为禁用并说明原因。

## 设置

| 操作 | 快捷键 |
| --- | --- |
| 打开设置；在设置页内再次按下返回工作区 | `Ctrl/Cmd+,` |

## 相关页面

- [使用终端工作区](../guides/terminal-workspace.md)
- [设置参考](settings.md)
