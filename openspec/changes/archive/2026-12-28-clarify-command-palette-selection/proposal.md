# Proposal

## Why

只有一个 Session 时，在命令面板搜索「切换」能找到两条禁用命令和一条可用命令。用户按方向键时很难看清当前项，选中禁用命令或没有匹配项时底部仍提示「Enter 执行」，按下后面板没有变化。见 REQ-008 与 `docs/iteration/ROUNDS/round-9.md`。

## What Changes

- 让用户在过滤、滚动和移动指针后都能辨认当前选择。选中禁用项时仍能读到它的名称、原因与已有快捷键。
- 底部只在当前命令可用时提示 Enter 执行。清空结果或选中禁用项时，保留搜索与退出入口。
- 沿用搜索框焦点、命令顺序与执行边界。按命令实际可用性更新提示。

## Capabilities

### New Capabilities

### Modified Capabilities

- `command-palette` 规定当前命令的可见标记、禁用说明的可读性以及执行提示随选择变化的条件。

## Impact

涉及 `apps/desktop` 的 Renderer 面板和样式、组件与浏览器回归、快捷键参考及工作区测试矩阵。沿用既有命令注册表、受限 preload API 和主题规则。第 9 轮另按现行 `theme-customization` 契约复核自定义颜色与实际表面错配，保留用户输入的合法色值。
