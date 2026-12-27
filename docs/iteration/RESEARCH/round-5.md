# 第 5 轮调研 · 浏览后台终端时，何时清除新输出提示

## 产品事实（2026-12-28 查阅）

**tmux 3.8a**（[2026-12-09 发布](https://github.com/tmux/tmux/releases/tag/3.8a)）

- 为目标窗口开启默认关闭的 `monitor-activity`。客户端已连接时，后台窗口持续输出，状态栏窗口名旁只挂一个 `#`。当前窗口内可见的其他窗格有输出，也不会给当前窗口挂 `#`。[开关](https://github.com/tmux/tmux/blob/3.8a/options-table.c#L1514-L1519) · [输出](https://github.com/tmux/tmux/blob/3.8a/input.c#L1042-L1056) · [置位](https://github.com/tmux/tmux/blob/3.8a/alerts.c#L221-L241) · [状态栏](https://github.com/tmux/tmux/blob/3.8a/tmux.1#L7965-L7990)
- 默认按 `Ctrl+B` 再按 `w`，窗口树也显示标记。↑↓ 浏览预览、Esc 退出均保留标记。选错可按 H 回起点，Enter 切入目标窗口即清除整窗标记。只读客户端无法使用该绑定。[前缀](https://github.com/tmux/tmux/blob/3.8a/tmux.1#L264-L269) · [绑定](https://github.com/tmux/tmux/blob/3.8a/key-bindings.c#L443) · [权限](https://github.com/tmux/tmux/blob/3.8a/key-bindings.c#L766-L773) · [命令标志](https://github.com/tmux/tmux/blob/3.8a/cmd-choose-tree.c#L32-L43) · [树与切换命令](https://github.com/tmux/tmux/blob/3.8a/window-tree.c#L38-L48) · [按键](https://github.com/tmux/tmux/blob/3.8a/mode-tree.c#L1647-L1668) · [回起点](https://github.com/tmux/tmux/blob/3.8a/tmux.1#L3013-L3019) · [确认](https://github.com/tmux/tmux/blob/3.8a/window-tree.c#L1551-L1560) · [切入](https://github.com/tmux/tmux/blob/3.8a/cmd-switch-client.c#L153-L156) · [清除](https://github.com/tmux/tmux/blob/3.8a/session.c#L504-L525)

**kitty 0.51.1**（[2026-11-23 发布](https://github.com/kovidgoyal/kitty/releases/tag/v0.51.1)）

- 在本机配置 `tab_activity_symbol ●`，默认关闭。未获焦窗格即使可见，收到文本也能点亮所属标签。连续输出只记一次，调整尺寸后 0.5 秒内忽略新活动。[配置](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/options/definition.py#L2390-L2400) · [文本](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/screen.c#L1736-L1740) · [置位](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/screen.c#L1460-L1470) · [重绘过滤](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/window.py#L1752-L1757) · [标签汇总](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/tabs.py#L613-L632)
- 绑定 `select_tab` 后按标题和窗格数找目标，本机切换未见额外授权。提示码未唯一匹配时可退格或 Esc 取消，目标标记保留。唯一匹配即切入，只清获焦窗格。标签仍亮可用 `Ctrl+Shift+]` 逐个查看。[选择器](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/boss.py#L4084-L4103) · [按键](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kittens/hints/main.go#L281-L348) · [切入](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/tabs.py#L1733-L1741) · [获焦清除](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/screen.c#L7342-L7349) · [修饰键](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/options/definition.py#L3778-L3781) · [下一窗格](https://github.com/kovidgoyal/kitty/blob/v0.51.1/kitty/options/definition.py#L4197-L4200)

## 用户反馈与版本差异

- **kitty 0.26.5，2023-01-12**。lyokha 新增分屏后连当前标签也亮了，逐个访问才消失。维护者次日解释为尺寸变化触发提示符重绘，1 月 15 日加入过滤，作者当日确认有效。[原帖 #5881](https://github.com/kovidgoyal/kitty/issues/5881) · [逐窗格复现](https://github.com/kovidgoyal/kitty/issues/5881#issuecomment-1380992386) · [解释](https://github.com/kovidgoyal/kitty/issues/5881#issuecomment-1381241294) · [修复](https://github.com/kovidgoyal/kitty/commit/865fc24975a9810c32305dac1708dfecb7e6f938) · [回测](https://github.com/kovidgoyal/kitty/issues/5881#issuecomment-1383165818)
- **tmux next-3.9，2026-09-14**。Q7xM4 报告后台窗口活动值为 1，会话汇总却为 0。可逐窗核对。3.8a 源码已遍历所有窗口，任一命中就返回 1。[原帖 #5599](https://github.com/tmux/tmux/issues/5599) · [9 月 20 日维护者回复](https://github.com/tmux/tmux/issues/5599#issuecomment-5748635410) · [汇总逻辑](https://github.com/tmux/tmux/blob/3.8a/format.c#L2874-L2888)

**推断与缺口**。Synapse Term 中 A、C 分屏可见，焦点在 A，隐藏的 B 和可见的 C 同时持续输出时，只有 B 应亮。键盘高亮 B 再取消应保留提示，B 真正显示到窗格才清除。若查看后再次隐藏，须等下一次输出才重亮。两款均未实测，源码只能确认切换或获焦，无法判断用户是否读到末行。[隐藏会话与新输出提示](../../../CONTEXT.md)
