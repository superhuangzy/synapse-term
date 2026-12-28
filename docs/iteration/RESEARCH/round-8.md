# 第 8 轮调研 · 关闭唯一可见窗格后，下一次输入去哪里

2026-12-28 查阅。设 A、B、C 依次排列，各有一个可写终端。刚从 A 切到 B，只有 B 可见。另设只剩 A、C 且无选中项，比较两个方向的首次切换。

## 产品事实

### Windows Terminal 1.25.3551.0

- `Ctrl+Shift+W` 关闭 B 的唯一窗格，连带关闭标签。与直接关闭当前标签一样，焦点回到最近使用的 A。若只关后台 C，当前仍为 B。切换器打开时可预览标签，终端要等切换器收起才获焦。[关闭入口](https://github.com/MicrosoftDocs/terminal/blob/904b39a541d9bd3f1a1e2a7b21dce060789f2836/TerminalDocs/customize-settings/actions.md#L932-L948) · [选择规则](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/TabManagement.cpp#L443-L488) · [焦点](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/TabManagement.cpp#L942-L970)
- 要去 C，按关闭后的序号用 `Ctrl+Alt+2`。越界序号会选末项。只读窗格拦截输入，关闭需确认。关完全部标签会关窗，重启默认开新标签，启用布局恢复可重建标签和窗格，原窗格内容不保留。[快捷键](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalSettingsModel/defaults.json#L751-L764) · [越界](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/TabManagement.cpp#L539-L550) · [只读](https://github.com/MicrosoftDocs/terminal/blob/904b39a541d9bd3f1a1e2a7b21dce060789f2836/TerminalDocs/customize-settings/actions.md#L1100-L1104) · [重开](https://github.com/MicrosoftDocs/terminal/blob/904b39a541d9bd3f1a1e2a7b21dce060789f2836/TerminalDocs/customize-settings/startup.md#L65-L85)

### GNU Screen 5.0.1

- 仅剩一个显示区域时，`Ctrl+A X` 移除区域无效，B 仍接收输入。`Ctrl+A k` 确认后才关闭普通窗口 B，优先回到先前显示的 A。用 `Ctrl+A d` 脱离后可在新终端运行 `screen -r` 接回仍运行的会话。[区域](https://cgit.git.savannah.gnu.org/cgit/screen.git/tree/src/doc/screen.texinfo?h=v.5.0.1#n2178) · [关闭](https://cgit.git.savannah.gnu.org/cgit/screen.git/tree/src/doc/screen.texinfo?h=v.5.0.1#n2595) · [确认](https://cgit.git.savannah.gnu.org/cgit/screen.git/tree/src/process.c?h=v.5.0.1#n443) · [重接](https://cgit.git.savannah.gnu.org/cgit/screen.git/tree/src/doc/screen.texinfo?h=v.5.0.1#n1727)
- `Ctrl+A "` 打开列表，方向键选 C，回车切入。目标不可读时提示拒绝，可改选其他窗口。即使能显示，缺写权限或写锁由他人持有时仍会拒绝输入。[列表](https://cgit.git.savannah.gnu.org/cgit/screen.git/tree/src/doc/screen.texinfo?h=v.5.0.1#n1606) · [切换检查](https://cgit.git.savannah.gnu.org/cgit/screen.git/tree/src/process.c?h=v.5.0.1#n5778) · [写入检查](https://cgit.git.savannah.gnu.org/cgit/screen.git/tree/src/window.c?h=v.5.0.1#n232)

## 无选中时，命令和快捷键如何选目标

- **GNU Screen** 用 `Ctrl+A -` 主动切到空白页，此时没有前台窗口。`Ctrl+A n` 和 `Ctrl+A p` 分别调用 `next` 和 `prev`，前者取首项 A，后者取末项 C。[空白入口](https://cgit.git.savannah.gnu.org/cgit/screen.git/tree/src/doc/screen.texinfo?h=v.5.0.1#n614) · [清空前台](https://cgit.git.savannah.gnu.org/cgit/screen.git/tree/src/process.c?h=v.5.0.1#n919) · [按键](https://cgit.git.savannah.gnu.org/cgit/screen.git/tree/src/process.c?h=v.5.0.1#n439) · [命令分派](https://cgit.git.savannah.gnu.org/cgit/screen.git/tree/src/process.c?h=v.5.0.1#n4762) · [首尾选择](https://cgit.git.savannah.gnu.org/cgit/screen.git/tree/src/process.c?h=v.5.0.1#n5852)
- **Windows Terminal** 的 `Ctrl+Shift+Tab` 绑定 `prevTab`，与命令共用选择逻辑。默认 `inOrder` 打开切换器。仅在 `disabled` 且查不到选中项时，源码以索引 0 为起点再走一步，按 A、C 两项推算，前后两个方向都会选 C。[绑定](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalSettingsModel/defaults.json#L751-L752) · [命令](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalSettingsModel/defaults.json#L565-L566) · [处理函数](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/AppActionHandlers.cpp#L155-L174) · [默认值](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalSettingsModel/defaults.json#L18-L24) · [算法](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalApp/TabManagement.cpp#L502-L526)

## 用户原帖与临时做法

- 2024-05-10，EdwinChan 连关标签时发现鼠标落在右邻，画面却显示左邻，需移开鼠标另点预览。2026-01-30，leo-brulotte 关掉临时标签后希望回到刚用过的标签。[右邻诉求](https://github.com/microsoft/terminal/issues/17244) · [最近使用诉求](https://github.com/microsoft/terminal/issues/19819)
- 2020-10-13，zadjii-msft 报告 Windows Terminal 预览版 1.5 在专注模式尝试关闭标签时丢失焦点，标签仍开着，标签栏隐藏，点击与快捷键均无法恢复。该问题在预览版 1.6.10272.0 发布修复。[复现步骤](https://github.com/microsoft/terminal/issues/7916) · [修复记录](https://github.com/microsoft/terminal/issues/7916#issuecomment-769272287)

**误写与切换成本（推断）**　自动回到 A 省一次选择。若用户以为右邻 C 已接手，立即粘贴可能误写 A。空白页需再执行一次切换，列表多一步确认目标的机会。

**缺口**　未实机验证 Windows Terminal 正常关闭后能否停在无选中状态。未找到 GNU Screen 对应用户原帖，或两款产品在相同配置下命令与快捷键选中不同目标的实测记录。
