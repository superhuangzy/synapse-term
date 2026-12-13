## Why

预研（2026-12-13）确认终端外观只有主题配色被持久化：字号是 `app.tsx` 的纯内存状态，重启回到默认值；字体、光标样式与 scrollback 上限硬编码在 `prototype-terminal.ts`，用户无法调整。`docs/reference/settings.md` 声称终端尺寸、字体和显示选项属于设置项，但实现中不存在对应设置，文档与代码失配。终端外观是本地渲染偏好，不改变 Session/PTY 语义，适合作为拆分后的第一个增长项落地。

## What Changes

- 在通用设置中增加 `terminalAppearance`：字号（10–26）、字体（固定可选集合）、光标样式（`block`/`underline`/`bar`）与 scrollback 上限（1,000–50,000），随设置文件持久化并在重启后恢复。
- 外观设置页新增“终端外观”区块，展示并编辑上述字段；所有修改经受限 preload API 保存，失败时显示可识别错误。
- 外观变更 MUST 实时应用到已打开的终端，不得销毁重建终端或丢失 scrollback；无法运行时修改的字段（如 scrollback 上限）MUST 明确只对新终端生效。
- `Ctrl/Cmd+=`、`Ctrl/Cmd+-`、`Ctrl/Cmd+0` 缩放 MUST 更新持久化字号，而不是只改内存状态；重启后保留最后一次缩放结果。
- 外观设置 MUST NOT 改变 PTY、Session、Sharing、MCP 或输出脱敏行为，只影响本地渲染。

## Capabilities

### New Capabilities

- `terminal-appearance-settings`: 终端字号、字体、光标样式与 scrollback 上限的持久化、实时应用、缩放快捷键联动与设置界面。

### Modified Capabilities

（无）

## Impact

- `apps/desktop/src/shared/contracts.ts` 与 `apps/desktop/src/main/settings/general-settings.ts`：`GeneralSettings` 增加 `terminalAppearance` 及校验。
- `apps/desktop/src/renderer`：`prototype-terminal.ts` 默认值改为从设置解析；`terminal-view.tsx` 支持运行时更新选项；`settings-workspace.tsx` 与新增 `terminal-appearance-settings-view.tsx`；`app.tsx` 的缩放快捷键写入设置。
- preload/Main：复用现有 `general.getSettings`/`updateSettings` 通道，不新增 IPC。
- 文档：`docs/reference/settings.md` 与 `docs/guides/terminal-workspace.md` 补充终端外观设置与快捷键行为。
- 验证范围：`pnpm verify`、`pnpm test:e2e`、真实 Electron 重启后外观恢复冒烟、`openspec validate add-terminal-appearance-settings --strict`、`git diff --check`。
