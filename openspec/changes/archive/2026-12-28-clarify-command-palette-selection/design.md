# Design

## Context

[提案](proposal.md)与[增量场景](specs/command-palette/spec.md)针对 REQ-008。Renderer 的 `CommandPalette` 从过滤列表与当前下标取得 `activeItem`。输入框用 `aria-activedescendant` 指向对应行，行已有 `aria-selected`、`aria-disabled`、原因与键位。静态底栏和整行透明度掩盖了这些信息。

## Goals / Non-Goals

**Goals**

- 让可见选择、辅助技术获取的选择、提示和 Enter 实际目标来自同一项。代码边界是面板的既有 props、输入事件和样式。

**Non-Goals**

- 命令注册、排序、执行和审批沿用现有工作区回调。Session 与 Sharing 仍按根目录 `CONTEXT.md` 和 ADR-0001、0013、0015 处理。Main、preload 和终端服务沿用现有接口。

## Decisions

- 底部通用提示由 `activeItem?.enabled` 决定。行内快捷键属于命令目录，始终按原键位显示。禁用项可供浏览，原因保留在原位置。隐藏整行会使用户失去恢复线索，额外保留一份可用状态则可能在过滤时过期。
- 选中行复用「全部会话」使用的内轮廓和语义焦点色，滚动边缘留出取整余量。这样搜索框能继续接收输入。只加深底色会压缩文字可用的对比度范围。
- 保留禁用原因与不可用指针，改用可读的辅助文字色。用实际面板表面校验各层文字和指示，沿用 `theme-customization` 的安全回退。整行降透明度会同时冲淡原因、键位和轮廓。
- 用户查 `docs/reference/shortcuts.md` 了解 Enter 的条件。按 ADR-0022 将视觉与按键回归写入 `docs/development/testing.md`，操作指南继续链接参考页。

## Risks / Trade-offs

- [禁用项看起来可执行] → 核对原因、禁用语义、提示与 Enter 结果，包含由鼠标重新选择的路径。
- [窄窗滚动截断或错误改选] → 在最小窗口及 Windows 分数缩放下检查首尾、静止指针和活动后代。用已有浏览器计算样式工具，避免以截图中抗锯齿像素判定文字对比。
- [自定义前景与表面不配对] → 用黑白反转及低对比输入测量实际表面，既有回退偏差按第 9 轮 P5 验证并修正。

## Migration Plan

随 Renderer 构建交付。若提示与实际动作不符或焦点回归，撤回本次面板与配套文档提交，复验原有命令入口。
