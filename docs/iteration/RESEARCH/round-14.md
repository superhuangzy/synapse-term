# 第 14 轮调研 · 调整终端外观后，认准并切回目标 Session

2026-12-30 核验。项目取设置与标签两份走查共同基线 `26b1949`。本轮用户明确要求优化设置和标签页 UI。以下为 P1 研究，具体布局和目标数值待 P3 评审。

## 同一任务与建议

用户从 Session A 进入「设置 → 外观」，改为浅色、深色或跟随系统，核对终端字体、字号和光标，返回后确认仍在 A，再从 20 个 Session 中切到已知的 B。B 与另一项同名同类型，另有长名称仅末尾不同的项。用户应能在输入前认准目标，避免依次打开终端试错。

建议把时间花在两个可验证的障碍上。**设置里能直接判断修改后的终端长什么样，返回后能从标签判断当前项及下一项是谁。** 设计采用分组说明与就近操作，顶部标签按创建顺序保留。把扩大首屏覆盖、辨认同名项和减少无效横滚作为收益指标。

## 项目依据与缺口

- **既有选择。** 2026-10-18，superhuangzy 在[视觉决议 #16](https://github.com/superhuangzy/synapse-term/issues/16#issuecomment-6244736054)和[导航决议 #17](https://github.com/superhuangzy/synapse-term/issues/17#issuecomment-6245172337)记录用户选定分区工作界面与紧凑顶部标签，日常 1–6 项可直接点，20 项可滚动或检索。同名后缀应延长至可区分。原型尺寸是比较基准。两条记录本轮均重读，未取得新的布局偏好或耗时反馈。
- **已有替代路径。** [第 12 轮](../ROUNDS/round-12.md)已交付可选会话总览，可按状态、名称或 ID 查找。也可经「全部会话」定位、查看完整信息或按 F2 改名。[第 13 轮](../ROUNDS/round-13.md)研究按固定 ID 清理多个目标。这里解决日常直接切换，沿用原确认及失败恢复，不扩大任何关闭范围。[工作区指南](../../guides/terminal-workspace.md)
- **设置走查。** Chromium Mock，1280×720 浅色下，外观滚动内容高 976px，视区高 660px。预览占 900×185px，字号等控件始于 y=792，滚到底时分类导航位于 y=−244 至 −100。360×600 下核心配色始于 y=613，终端外观始于 y=970。已有预览复用配色解析，但 12px 样例和固定方块光标不能核对字号和光标。设置树 `.tmp-iteration/P1-settings.md`、`before.json`、`before-appearance-light-1280.png`，对应[预览代码](../../../apps/desktop/src/renderer/theme/theme-settings-view.tsx)。
- **标签走查。** 同基线，1280×720 下 5 项和 20 项都仅 3 项完整可见，5 项时容器 754px、内容 1004px。两个「本地开发 Git Bash」及对应关闭按钮重名，新输出与 Sharing 并存时长名仅余 48px。360×600 浅深色各向右滚动一次，完整标签均为 0，左侧只剩关闭按钮。窗口从两侧缩放到同一 1500px，分别出现 2 个和 0 个箭头。标签树 `.tmp-iteration/tab-audit.md`、`before/metrics.json`、`before/resize-and-ax.json`、`before/dark-360-20-scroll.png`，对应[按视宽 75% 滚动的代码](../../../apps/desktop/src/renderer/sessions/session-tab-list.tsx)。
- **规格与实现差异。** [desktop-terminal](../../../openspec/specs/desktop-terminal/spec.md)要求标签显示 Alias、终端类型和 PTY 可用性，基线 [styles.css](../../../apps/desktop/src/renderer/styles.css) 在 ≤520px 隐藏类型，360px 实测类型宽度为零。导航决议要求同名可分，标签及关闭按钮仍缺少后缀。[settings-workspace](../../../openspec/specs/settings-workspace/spec.md)要求正文 4.5∶1、必要控件边界和焦点 3∶1，设置走查估算浅色预览标题约 4.1∶1、字号输入边界对内部背景浅深约 1.2∶1 和 1.6∶1。应复测实际相邻颜色与透明度，不能靠隐藏类型、缩字或弱化说明换空间。

上述数据来自两位走查者的分段场景，研究员复核了原始几何数据、可访问树、截图与代码。20 项普通名和 5 项混合状态分别测得，尚未实测 20 个混合长名从改主题到切回的完整路径。临时证据仅保存在对应工作树，未计作用户访谈、竞品实机体验或原生平台验证。

## 官方材料对照

下列官方材料与原帖均在 2026-12-30 读取。比较范围限本地用户调整自己界面和切换已开终端。材料没有证明切主题必然恢复原焦点、能自动识别同名目标或保存失败无损，未写明的行为不作推断。

### Windows Terminal · 直接对照

- [应用外观](https://github.com/MicrosoftDocs/terminal/blob/886e4d1083adcf5d0ea6bd80a33d499a87b01da0/TerminalDocs/customize-settings/appearance.md#L24)支持系统、深浅主题。[配置文件外观](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalSettingsEditor/Profiles_Appearance.cpp#L46)在禁用输入的控件中预览并更新设置，使用[样例输出](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalSettingsEditor/PreviewConnection.cpp#L14)。v1.25.3551.0 的[保存与重置](https://github.com/microsoft/terminal/blob/v1.25.3551.0/src/cascadia/TerminalSettingsEditor/MainPage.cpp#L861)在写盘失败时给出警告，可从原设置重载。
- 回到标签可选[等宽、按标题或非活动项缩至图标](https://github.com/MicrosoftDocs/terminal/blob/886e4d1083adcf5d0ea6bd80a33d499a87b01da0/TerminalDocs/customize-settings/appearance.md#L182)，另有[标签搜索](https://github.com/MicrosoftDocs/terminal/blob/886e4d1083adcf5d0ea6bd80a33d499a87b01da0/TerminalDocs/customize-settings/actions.md#L560)和[改名、清空恢复默认标题](https://github.com/MicrosoftDocs/terminal/blob/886e4d1083adcf5d0ea6bd80a33d499a87b01da0/TerminalDocs/customize-settings/actions.md#L647)。同类 Shell 可能共用图标。适合借鉴独立样例与可预测宽度，图标折叠会移除本项目必需的身份信息。

### Warp · 直接对照

- [主题选择器](https://docs.warp.dev/terminal/appearance/themes/)在 Settings → Appearance 选中主题后即更新界面，勾选保存，叉号还原。[标签](https://docs.warp.dev/terminal/windows/tabs/)的颜色取自主题，支持点击、相邻切换、首八项和末项快捷键、双击改名。以上只需本地界面操作，文档未说明写盘失败恢复。
- 位置熟悉时可以直达，处在中段的同名目标仍需身份线索。采用清晰的当前项标记。保留本项目既有逐项保存规则，不增加第二个全局确认，也不要求逐个手工配色或改名。

### VS Code 集成终端 · 相邻产品

- [颜色主题](https://github.com/microsoft/vscode-docs/blob/98fd20ed40dfda56a143a4f10fa7f244e70ad07a/docs/configure/themes.md#L16)可用上下键预览、Enter 确认。1.151.1 [选择器源码](https://github.com/microsoft/vscode/blob/1.151.1/src/vs/workbench/contrib/themes/browser/themes.contribution.ts#L323)显示未确认关闭会恢复原主题，设置出错也尝试恢复。仅比较已安装主题。
- [终端标题和说明](https://github.com/microsoft/vscode-docs/blob/98fd20ed40dfda56a143a4f10fa7f244e70ad07a/docs/terminal/appearance.md#L70)分开配置，支持目录等辅助信息，Windows 目录名依赖 Shell 集成。[列表状态与组间切换](https://github.com/microsoft/vscode-docs/blob/98fd20ed40dfda56a143a4f10fa7f244e70ad07a/docs/terminal/basics.md#L46)分离状态图标与导航。其纵向列表和分组与本项目不同。可借用主次信息层级，仅取既有摘要中的终端类型和 ID 后缀。

## 作者原帖与相反证据

- Windows Terminal [intherightdirection，2024-07-04，#17519](https://github.com/microsoft/terminal/issues/17519)肯定已有预览，但检查字体连字仍要实际应用并手试。未注明版本。启发是样例应能核验所改属性，尚无本项目新增连字设置的依据。
- Windows Terminal [delanym，2025-02-12，#18564](https://github.com/microsoft/terminal/issues/18564)报告部分屏幕和角度下活动项难辨。[次日作者跟帖](https://github.com/microsoft/terminal/issues/18564#issuecomment-2655754157)通过手工设置主题解决，未注明版本。默认标记应足够清楚，另设一套标签颜色编辑器的证据不足。
- Warp [fxzer，2025-08-29，#7227](https://github.com/warpdotdev/warp/issues/7227)，macOS 15.5.0、`v0.2025.08.20.08.11.stable_03`，希望底色更容易区分，也明确未阻断日常使用。[dannyneira，2026-03-02，#8801](https://github.com/warpdotdev/warp/issues/8801)在多项或特定主题下希望恢复强调线。两种建议都指向当前项辨识，不能据此断言某一视觉方案胜出。
- VS Code [bronius，2025-05-23，#249628](https://github.com/microsoft/vscode/issues/249628)给出两个仅尾段不同的项目路径，缩窗后要逐个点开，建议悬停显示完整标题。未注明版本。**长名截断与完全同名需要分别处理**，完整名称只能解决前者，且鼠标悬停不能覆盖键盘用户。

以上为个人历史反馈，不能推出相关产品今天仍有同一缺陷，也不能推算本项目使用频率或节时比例。

## 建议交给 P3 的验收路径

1. **找得到、看得准。** 宽窗分类常驻，窄窗三类置顶，切类后内容从首项开始。主题选择有文字、勾选和独立焦点，同屏展示采用有效配色、字号、字体及光标的样例。1280×720 争取首屏可操作全部四个终端外观字段，360×600 至少可见主题、预览与核心配色开关。26px 样例允许换行。保持 ANSI 编辑器默认折叠、滚动上限仅影响新终端的说明。[终端外观](../../../openspec/specs/terminal-appearance-settings/spec.md) · [主题](../../../openspec/specs/theme-customization/spec.md)
2. **改错可恢复。** 区分所选模式和系统实际深浅。读失败可重试，保存失败保留可修正的草稿与错误，生效值沿用最近成功结果，之后只改字号不会夹带失败主题。低对比度合法自定义值可继续编辑，警告与桌面安全回退保留。MCP 服务与通用采用相同分组，复制紧邻值，吊销等危险操作分开，保留审批模式警告、更新提示和安装确认。[设置规格](../../../openspec/specs/settings-workspace/spec.md)
3. **先认出 A，再找到 B。** 返回后原活动终端仍获焦，保留输出、窗格和已打开总览的条件。当前、悬停、焦点分别可辨。标签用主行显示名称，次行保留类型和同名后缀。完整长名在提示和可访问名称中可查，长前缀不同尾段可比较保留末段的省略方式。同名项沿用 [getSessionLabel](../../../apps/desktop/src/renderer/session-alias.ts)，按全体 Session 取最短可区分的至少四位后缀，短 ID 用全长。关闭按钮也能识别目标，操作仍绑定完整 ID。
4. **滚动不误切。** 以容器实际可用空间决定完整列数，箭头按完整标签边界移动。1280×720 下 5 项均完整、20 项至少 5 项作为试验目标。360/420px 每次箭头滚动结束至少完整显示 1 项及其关闭控件，1500px 往返结果一致。浏览不写入 PTY、不清除新输出。测试键盘方向键、Home/End、F2、菜单、已有分屏和减弱动画。选择 B 后仅向实际获焦的 B 输入一次，其他同名项、Sharing 和活动终端内容不受影响。[桌面终端](../../../openspec/specs/desktop-terminal/spec.md) · [领域边界](../../../CONTEXT.md)

**最强反对理由与取舍。** 已有查询、总览和改名可完成任务。多塞两个标签可能反而截掉区分长名的末段，过度压缩设置会削弱说明和点击区域。应在 1、5、20 项及系统、浅深、自定义主题下比较完整可见数、可见标题宽度、命中区域、同名可访问名称和目标切换结果。若数量与辨认冲突，优先保留辨认信息和独立操作目标，放宽列数，保留搜索。若首屏目标迫使缩小字号或隐藏提示，允许内容继续滚动。

## 取证与恢复

公开 Web 搜索 1 批缺少服务提供方，转用 `curl` 读取官方文档与固定源码，`gh api` 只读公开 Issue 正文和作者跟帖。首次较窄的 Windows Terminal 检索无命中，放宽标题词后找到原帖。`rg` 在两次命令中不可用，改用 `find`、`grep`。多份合并读取在终端被截断，按文件和具体行段复核有效段落。未改 Git、未对外发言。尚缺 Windows/macOS 原生标题栏、真实 PTY、读屏设备与真人错选率验证，待实施后分开验收。
