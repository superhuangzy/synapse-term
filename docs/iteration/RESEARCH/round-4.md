# 第 4 轮调研 · 取消切换后，下一键落在哪里

## 产品事实（2026-12-28 查阅）

**WezTerm 20240203-110809-5046fc22**（[发布于 2024-02-03](https://github.com/wezterm/wezterm/releases/tag/20240203-110809-5046fc22)）

- 按官方示例绑定 `Alt+9`，仅搜当前窗口的标签，无额外授权步骤。输入关键词，↑↓ 移动高亮，Enter 激活。无匹配可退格改搜，有查询时按一次 Esc 也会退出，重开时筛选词为空。[绑定](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/docs/config/lua/keyassignment/ShowLauncherArgs.md#L13-L45) · [激活目标](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/wezterm-gui/src/overlay/launcher.rs#L285-L293) · [空结果](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/wezterm-gui/src/overlay/launcher.rs#L431-L443) · [按键与初始化](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/wezterm-gui/src/overlay/launcher.rs#L500-L620)
- Esc 只撤下标签级选择器，原标签仍活动。键盘输入优先回到原窗格的搜索层，搜索层保存查询词、结果和当前位置。若原先正在编辑搜索词，下一普通字符会追加到原词。[退出](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/wezterm-gui/src/overlay/mod.rs#L47-L53) · [移除范围](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/wezterm-gui/src/termwindow/mod.rs#L3388-L3405) · [输入顺序](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/wezterm-gui/src/termwindow/mod.rs#L3240-L3270) · [搜索状态](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/wezterm-gui/src/overlay/copy.rs#L67-L84) · [续写查询](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/wezterm-gui/src/overlay/copy.rs#L1139-L1154)

**tmux 3.8a**（[发布于 2026-12-09](https://github.com/tmux/tmux/releases/tag/3.8a)）

- 默认 `Ctrl+B` 后按 `w` 打开窗口树，只读客户端无法用该绑定。按 `Ctrl+S` 搜名称，提交后 ↑↓ 浏览，未命中保留原高亮，可按 `H` 定位起点。按 Enter 切到高亮项。手册列 `q` 退出，源码也接受 Esc。[前缀](https://github.com/tmux/tmux/blob/3.8a/tmux.1#L264-L269) · [绑定](https://github.com/tmux/tmux/blob/3.8a/key-bindings.c#L443) · [权限](https://github.com/tmux/tmux/blob/3.8a/key-bindings.c#L766-L773) · [命令标志](https://github.com/tmux/tmux/blob/3.8a/cmd-choose-tree.c#L32-L43) · [手册](https://github.com/tmux/tmux/blob/3.8a/tmux.1#L2986-L3031) · [未命中](https://github.com/tmux/tmux/blob/3.8a/mode-tree.c#L1273-L1295) · [按键](https://github.com/tmux/tmux/blob/3.8a/mode-tree.c#L1647-L1668) · [确认与退出](https://github.com/tmux/tmux/blob/3.8a/window-tree.c#L1551-L1560)
- Esc 关闭窗口树，原窗格回到上一模式。若此前在复制模式查看搜索命中，查询词随该模式保留。尺寸变化会清除选区，已有搜索标记仅在未超时时重算。[模式栈](https://github.com/tmux/tmux/blob/3.8a/window.c#L1752-L1825) · [复制模式](https://github.com/tmux/tmux/blob/3.8a/window-copy.c#L179-L190) · [查询词](https://github.com/tmux/tmux/blob/3.8a/window-copy.c#L338-L349) · [重算条件](https://github.com/tmux/tmux/blob/3.8a/window-copy.c#L1190-L1245)

## 用户反馈与推断

- **用户原帖**（2025-01-01，macOS 15.2，上述 WezTerm 稳定版）。PrayagS 输入后高亮跳回鼠标所在行，移开指针才稳定。源码确实按鼠标纵坐标更新高亮。原帖未描述取消后的焦点。[原帖 #6534](https://github.com/wezterm/wezterm/issues/6534) · [鼠标处理](https://github.com/wezterm/wezterm/blob/20240203-110809-5046fc22/wezterm-gui/src/overlay/launcher.rs#L558-L569)
- **推断与缺口**。在 Session A 的输出搜索框输入半个词，打开切换器并移到 B，按 Esc 后继续输入。可核对 A 仍活动、原词接续、按键未进入 PTY。两款均未实测，尤其 tmux 的搜索提示会先处理按键，能否从未提交的查询直接打开窗口树仍待验证。[提示处理](https://github.com/tmux/tmux/blob/3.8a/server-client.c#L1839-L1872) · [Session 边界](../../../CONTEXT.md)
