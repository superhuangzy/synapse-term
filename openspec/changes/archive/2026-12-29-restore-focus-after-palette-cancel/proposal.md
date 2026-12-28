# Proposal

## Why

用户查阅命令后点遮罩，工作区下一字符会丢失。在设置页用 Esc、原快捷键或遮罩取消后，输入框和分类都丢失焦点，再按 Tab 只能从页首开始。REQ-009 的复现记录见 `docs/iteration/ROUNDS/round-10.md`。[设置操作决议](https://github.com/superhuangzy/synapse-term/issues/19#issuecomment-6266323884)

## What Changes

- 三种取消方式按当前界面归焦。工作区回到活动终端或对应空窗格，设置页回到原控件并保留可编辑文字的选区。
- 设置控件失效时回到当前分类。零会话时优先恢复可用的原控件，缺失时聚焦快速新建入口。
- 用户执行命令时由目标操作接焦，审批卡片继续优先处理按键。

## Capabilities

### New Capabilities

### Modified Capabilities

- `command-palette` 修改 Palette Open and Close，明确取消时的目标、输入去向及例外。

## Impact

`apps/desktop` Renderer、对应键盘与浏览器测试、`docs/reference/shortcuts.md`、`docs/development/testing.md`。现有快捷键说明笼统写成 Esc 回到终端，设置页会隐藏工作区，需要按界面说明。复用既有 Session、Sharing、审批与终端接口，在 Windows Electron 验证首键去向。
