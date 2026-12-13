# Design

## Context

`GeneralSettings` 当前包含 `hideCompletionProbeEcho`、`themeMode` 与 `customTheme`，由 Main 的 `general-settings.ts` 持久化和校验，经 `general.getSettings`/`updateSettings` preload API 读写。终端选项硬编码在 `prototype-terminal.ts`（字号 14、JetBrains Mono、scrollback 10,000、光标闪烁），`app.tsx` 的 `fontSize` 是纯内存状态，缩放快捷键只改该状态。`TerminalView` 在挂载时用 `prototypeTerminalOptions` 创建 xterm，并在 `fontSize` 变化时重建或更新。外观设置页目前只有 `ThemeSettingsView`。约束见 proposal.md 与 `desktop-terminal` 的终端交互要求。

## Goals / Non-Goals

**Goals:**

- 让字号、字体、光标样式与 scrollback 上限成为可持久化的本地设置。
- 外观变更实时应用到已打开终端，不重建终端、不丢 scrollback。
- 缩放快捷键与设置界面共享同一持久化值。
- 设置界面明确每个字段的生效范围与合法区间。

**Non-Goals:**

- 不引入任意字体上传、字体文件管理或系统字体枚举。
- 不改变主题配色、ANSI 色板或终端渲染库。
- 不改变 PTY/Session 生命周期、Sharing、MCP 或脱敏。
- 不持久化布局、分屏或每个 Session 的独立外观。

## Decisions

### 1. 外观字段并入 `GeneralSettings`，复用现有 preload 通道

`GeneralSettings` 增加 `terminalAppearance: { fontSize, fontFamily, cursorStyle, scrollback }`，由 `sanitizeGeneralSettings` 逐字段校验。选择并入现有设置：外观是本地 UI 偏好，与主题、探针回显同属“通用设置”，复用已有的读写、失败提示与持久化路径，不新增 IPC 或存储文件。替代方案是独立的 `terminal.json` 与专用通道，隔离更彻底但增加一套加载/保存/迁移逻辑，当前规模不值得。

### 2. 字体使用内置枚举，不做自由文本

`fontFamily` 取值限定为 `jetbrains-mono`（随应用打包）与 `system-mono`（平台等宽回退栈）。选择枚举：应用只保证打包字体的可用性，自由文本会带来字体缺失、渲染差异与 CSS 注入面；枚举可以在 UI 中直接展示可验证的选项。替代方案是自由输入 + 白名单校验，灵活但无法保证跨平台效果。

### 3. 字号、字体、光标运行时更新；scrollback 只对新终端生效

`TerminalView` 增加 `appearance` prop，在其变化时设置 `terminal.options.fontSize`、`fontFamily`、`cursorStyle`，并通过既有 `scheduleFit()` 重新适配。scrollback 在 xterm 创建后是否可改取决于版本行为，本设计不依赖该能力：设置界面明确“对新终端生效”，新建终端使用最新值。选择不重建终端：重建会丢失 scrollback 与输出订阅，违反规格。替代方案是为 scrollback 重建终端，代价不可接受。

### 4. 缩放快捷键去抖持久化，本地状态先行

`app.tsx` 的缩放处理继续立即更新本地字号以保持手感，同时以约 250ms 去抖调用 `api.general.updateSettings({ terminalAppearance: { ...current, fontSize } })`。保存失败只记录错误，不回滚本地缩放；下次设置加载以磁盘值为准。选择去抖：按住快捷键会连续触发，逐次 IPC 会放大写入并与设置串行化队列竞争。替代方案是每次按键都保存，简单但产生大量写入。

### 5. 启动时加载外观设置，默认值兜底

`App` 启动时并行读取 `api.general.getSettings()`，在加载完成前使用默认外观；加载完成后应用到所有终端。选择在 Renderer 加载而非 Main 注入：preload 已提供读取接口，Main 不需要新增启动参数；短暂默认值渲染可接受。替代方案是 Main 在窗口创建前读取并通过额外参数注入，减少一次闪烁但扩大 IPC 契约。

### 6. 设置界面新增独立区块组件

新增 `TerminalAppearanceSettingsView`，在 `SettingsWorkspace` 的外观分类中渲染于 `ThemeSettingsView` 之后。组件接收当前 `GeneralSettings`、`busy` 与 `onChange`，不直接调用 preload；保存仍由 `SettingsWorkspace` 的 `applyGeneral` 统一处理。选择独立组件：`ThemeSettingsView` 已 327 行，继续加入外观控件会混淆主题与终端渲染两个关注点。

## Risks / Trade-offs

- [字体枚举无法满足用户自定义字体需求] → 先提供两个可验证选项；后续可扩展为受控字体列表，不改变存储格式。
- [scrollback 只对新终端生效可能让用户困惑] → 设置界面显式提示生效范围；测试覆盖新旧终端差异。
- [去抖保存期间应用退出可能丢失最后一次缩放] → 去抖窗口 250ms，退出前设置串行化会完成已入队写入；极端情况下最多丢失最后一次按键。
- [启动时先渲染默认字号再切换，出现轻微闪动] → 设置加载与首个 Session 创建并行，通常在终端挂载前完成；必要时在加载完成前延迟终端挂载。
- [运行时修改字体可能触发布局抖动] → 复用 `scheduleFit` 的 rAF 合并；测试覆盖连续修改。

## Migration Plan

无数据迁移。`terminalAppearance` 缺失时使用默认值；首次保存后写入现有 `general.json`。回滚为移除字段与 UI，旧设置文件中的多余字段会被现有校验忽略，不影响启动。安全停止条件：若运行时选项更新导致终端异常，回退为“仅新建终端应用”并保留持久化。

## Open Questions

（无）
