# Proposal

## Why

REQ-005 的三窗格实测中，左侧 A、右上 B、右下 C 同时运行。关闭 C 后 B 填满右侧，下一键却交给 A，继续操作 B 还需点击或用方向键切换。

## What Changes

- 关闭焦点窗格成功或收起焦点空窗格时，焦点跟随接管该区域的窗格。接管区域有多个窗格时，从左侧或上方开始逐层选择第一个窗格。
- 选中空窗格时焦点交给「收起空窗格」。保留仅关闭 Session、取消、失败、最后一项复位以及审批卡片的现有处理规则。

## Capabilities

### New Capabilities

### Modified Capabilities

- `split-pane-layout`：规定嵌套布局中折叠后的焦点和下一次输入目标。

## Impact

影响 `apps/desktop` 的 Renderer 布局选择、工作区回归和真实终端验证。更新 `docs/guides/terminal-workspace.md` 和 `docs/development/testing.md`。沿用现有 Session 关闭、输入及 Sharing 契约，复用当前 preload API 和依赖。
