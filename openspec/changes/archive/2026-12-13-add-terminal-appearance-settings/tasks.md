# Tasks

## 1. 设置模型与持久化

- [x] 1.1 先补失败测试：`terminalAppearance` 缺失时使用默认值，单字段非法时只回退该字段，合法字段保留；运行测试确认红
- [x] 1.2 在 `shared/contracts.ts` 与 `general-settings.ts` 增加 `terminalAppearance` 类型、默认值与逐字段校验；运行 1.1 用例转绿，并确认既有设置测试不回归

## 2. 终端应用

- [x] 2.1 先补失败测试：外观变化时 `TerminalView` 更新 xterm 选项且不重建终端、不清空 scrollback；运行测试确认红
- [x] 2.2 在 `TerminalView` 增加 `appearance` prop 并在变化时更新字号、字体与光标样式，复用 `scheduleFit` 重新适配；运行 2.1 用例转绿
- [x] 2.3 新建终端使用最新 scrollback 上限，并在设置界面提示该字段的生效范围；补充新旧终端差异测试

## 3. 缩放与启动加载

- [x] 3.1 先补失败测试：缩放快捷键 MUST 通过 preload API 持久化字号，去抖后只保存最终值；运行测试确认红
- [x] 3.2 在 `app.tsx` 接入去抖保存，并在启动时读取 `general.getSettings()` 应用外观；运行 3.1 用例转绿，确认边界 10/26 与重置 14 行为正确

## 4. 设置界面

- [x] 4.1 新增 `TerminalAppearanceSettingsView` 并在外观分类渲染，覆盖字号、字体、光标样式与 scrollback 的展示、范围提示与保存失败反馈；组件测试通过
- [x] 4.2 更新 `docs/reference/settings.md` 与 `docs/guides/terminal-workspace.md` 的外观设置与缩放说明；运行 `pnpm format:check` 与 `pnpm docs:check`

## 5. 整体验证

- [x] 5.1 运行 `pnpm verify`、`pnpm test:e2e`、真实 Electron 重启后外观恢复冒烟、`npx -y @fission-ai/openspec validate add-terminal-appearance-settings --strict` 与 `git diff --check`，记录实际结果
