# 技术债

## TD-001 · 工作区键盘路由

[工作区快捷键](../../apps/desktop/src/renderer/workspace/use-workspace-shortcuts.ts)的事件处理复杂度为 83，包含窗口级分派、焦点和输入法优先级。拆分前须证明分派顺序等价。第 1 轮用[基线指标](ROUNDS/round-1.md)跟踪，出现同源回归或到第 3 轮评估。
