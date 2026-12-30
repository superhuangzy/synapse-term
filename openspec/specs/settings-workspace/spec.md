# settings-workspace Specification

## Purpose
规定桌面端设置工作区：独立进入、返回终端工作区，通过分类导航按外观、MCP 服务、通用的顺序组织配置区块。

## Requirements

### Requirement: Dedicated Settings Workspace
桌面端 MUST 提供独立的 Settings Workspace。用户点击 Header 设置按钮时，系统 MUST 进入设置工作区而不是打开混合下拉菜单；设置工作区 MUST 保留 `Synapse Term` 品牌、返回 Terminal Session 工作区的入口和真实配置区块。分类 MUST 按“外观、MCP 服务、通用”排列，首次打开 MUST 默认选择外观；宽窗口使用左侧分类导航，窄窗口使用顶部分类导航。当存在可用或待安装应用更新时，左侧「通用」导航项 MUST 同步展示视觉提示点（且不改变导航项无障碍文本）。设置工作区在加载状态与正常状态下 MUST 保持统一背景表面无视觉断层，并合理约束侧栏高度。渲染端样式导入 MUST 避免重复打包基础字体与工具样式。

#### Scenario: Open the Settings Workspace
- **WHEN** 用户点击 Header 的“设置”按钮
- **THEN** 系统 MUST 进入 Settings Workspace，显示按“外观、MCP 服务、通用”排列的分类导航与当前分类的真实配置内容，不显示旧的设置下拉菜单

#### Scenario: Update dot propagates to General navigation item
- **WHEN** 应用检测到可用或已就绪的更新候选且用户进入 Settings Workspace
- **THEN** 左侧「通用」导航项 MUST 显示更新提示点且其无障碍文本仍保持为「通用」

#### Scenario: Order general settings by routine use
- **WHEN** 用户选择通用分类
- **THEN** 系统 MUST 先显示软件更新，再显示完成探针回显可见性设置，并在有可下载更新时突出「下载更新」主按钮；更新仍需明确安装确认，诊断设置仍只影响本地 UI 输出

#### Scenario: Recover from settings load failure
- **WHEN** 设置读取失败
- **THEN** 系统 MUST 显示失败状态与重试入口，不得无限显示加载状态

### Requirement: MCP Service Configuration Section
设置工作区 MUST 提供“MCP 服务”配置区块，包含：启用/禁用开关（默认关闭，附运行状态）；连接串复制（仅启用后可用）；审批模式三选一（只读／托管／完全权限），其中完全权限选项 MUST 附高风险提示文案；Token 管理（生成、吊销、显示/隐藏、复制）；已共享会话列表（会话名与共享时间），每项 MUST 提供单独取消共享动作。所有操作 MUST 经受限 preload API 交由 Main 处理，Renderer MUST NOT 直接访问设置文件或 HTTP 端点。

#### Scenario: Toggle MCP endpoint
- **WHEN** 用户打开启用开关
- **THEN** 运行状态变为运行中，连接串区域可复制；关闭开关后端点停止且状态回到已停用

#### Scenario: Review and revoke a shared session
- **WHEN** 用户查看已共享会话列表并点击某项的取消共享
- **THEN** 该会话从列表移除，外部客户端通过 `synapse_status` 查询得到 `status: expired`，调用其余工具收到 `SESSION_EXPIRED`

#### Scenario: Choose full permission mode
- **WHEN** 用户选择完全权限模式
- **THEN** 界面展示高风险提示文案后保存该选择，且该选择被显式记录为用户操作

### Requirement: Return to Terminal Workspace
Settings Workspace MUST 提供明确的“返回工作区”操作；返回后 MUST 恢复 Terminal Session 工作区的 Header、终端和活动 Session 状态，不得创建新的 Session。当前应用运行期间再次打开设置 MUST 保留上次选择的分类，此导航状态不构成 Session 持久化。

#### Scenario: Return from settings
- **WHEN** 用户点击 Settings Workspace 的“返回工作区”
- **THEN** 系统 MUST 返回 Terminal Session 工作区，并保留进入设置前的活动 Session

### Requirement: Settings Readability Across Schemes
设置工作区的正文、说明、标签、按钮、输入控件、风险提示、选中态和禁用态 MUST 使用与当前有效 scheme 匹配的语义颜色。正常文字与其背景对比度 MUST 至少为 4.5:1，非文字控件边界与焦点指示 MUST 至少为 3:1；状态不能只依赖颜色表达，选中、聚焦、危险和禁用状态还 MUST 具有边框、图标、文字或明度差异。

#### Scenario: Light settings remain readable
- **WHEN** 用户在有效 scheme 为 `light` 时打开设置工作区并查看通用、外观或 MCP 服务区块
- **THEN** 主要文字、辅助说明、模式选项、Token 控件、警告和操作按钮 MUST 清晰可读，不得使用仅适用于深色背景的浅色文字

#### Scenario: Settings states are distinguishable
- **WHEN** 用户在设置工作区中悬停、聚焦、选中、禁用或触发危险操作
- **THEN** 对应控件 MUST 以符合当前 scheme 的边框、背景、图标或文字变化清晰表达状态，并保留可见焦点指示

#### Scenario: Settings remain usable at narrow width
- **WHEN** 设置工作区宽度不足以并排展示导航、卡片或操作按钮
- **THEN** 内容 MUST 按既定响应式布局换行或堆叠，文字、按钮和输入控件不得相互覆盖、被裁切或溢出视口

### Requirement: Optional macOS split shortcuts

macOS 通用设置 MUST 提供仅影响分屏方向键位的 iTerm2 预设。缺省、旧设置缺字段或值无效时沿用原键位。保存成功后，实际操作、命令面板和工具提示 MUST 同步更新，重新启动仍生效。

#### Scenario: Change and restore macOS split shortcuts

- **WHEN** macOS 用户开启 iTerm2 分屏预设
- **THEN** Cmd+D 向右拆分，Cmd+Shift+D 向下拆分，方向聚焦与搜索行为保持原样
- **AND** 关闭预设后恢复 Cmd+Shift+D 向右、Cmd+Shift+E 向下

#### Scenario: Other platforms keep existing mappings

- **WHEN** 非 macOS 用户打开通用设置或使用终端
- **THEN** 不显示 macOS 分屏预设，原分屏组合键与 Ctrl+D 的 Shell 语义不变

### Requirement: Effective settings follow successful saves

通用设置 MUST 按请求顺序基于最近一次成功结果合并、保存和应用。每次成功返回该次快照，失败须明确告知用户，不能将未保存字段混入后续无关修改。既有字号临时缩放和编辑草稿的反馈规则保持不变。

#### Scenario: Rejected theme or shortcut change

- **WHEN** 修改主题或分屏键位保存失败，随后重新进入设置并只保存字号
- **THEN** 已保存设置与已应用主题和键位继续一致，失败的修改不会随字号修改生效

#### Scenario: Two changes arrive together

- **WHEN** 两个不同字段几乎同时被修改
- **THEN** 每次成功都有对应的生效结果，最终快照包含所有成功修改，首项失败不会阻止第二项

#### Scenario: Inspect the effective terminal palette

- **WHEN** 用户修改终端自定义 ANSI 颜色后关闭自定义配色，再查看颜色编辑器
- **THEN** 色块、文字值、预览和实际终端均呈现当前内置配色，重新启用后恢复已保存的自定义颜色

### Requirement: Manual check cooldown feedback

更新检查 MUST 在上次检查发起后的 30 秒内限制重复检查。剩余等待时间须可见，切换设置页面不重置期限，不影响独立的下载、取消和手动下载入口。

#### Scenario: Fail quickly and return to settings

- **WHEN** 检查很快失败，用户在发起后第 5 秒重新进入设置
- **THEN** 重试按钮禁用并说明剩余时间，发起后满 30 秒且检查已结束时可再次发起，单击只触发一次新检查

#### Scenario: Timeout consumes the cooldown

- **WHEN** 本次检查失败时距发起已满 30 秒
- **THEN** 可以立即重试，不从完成时间重新限频

### Requirement: Identify individual unshare actions

「已共享 Session」列表中的「取消共享」按钮 MUST 在无障碍名称中标明操作与会话名。同名项 MUST 附加能相互区分的 Session ID 后缀，使用末 4 位并在冲突时延长，短 ID 使用全长。每行显示完整 ID。

#### Scenario: Distinguish shared Sessions with matching names

- **WHEN** 两个已共享的同名 Session 的 ID 末 4 位相同
- **THEN** 逐个聚焦取消共享按钮能从无障碍名称听到不同的后缀，均与本行 ID 相符

#### Scenario: Unshare one target by keyboard

- **WHEN** 用户用键盘激活其中一个按钮且取消共享成功
- **THEN** 只移除目标的 Sharing，其他 Session 的共享状态和本地终端继续保留
- **AND** 列表中会话名已唯一的按钮恢复为操作名和会话名

### Requirement: Persistent settings navigation

设置内容 MUST 能独立滚动，保留分类和返回入口。外观、MCP 服务和通用中的相关值与操作 MUST 就近分组，并保留原顺序、风险说明和确认步骤。

#### Scenario: 滚动后切换分类

- **WHEN** 用户在 1280×720 或 360×600 将外观滚动到底部，再切换到 MCP 服务或通用
- **THEN** 分类始终可见，新分类从顶部显示，当前项和焦点分别可辨，返回工作区后再次进入仍记住所选分类

#### Scenario: 核对服务和更新

- **WHEN** 在浅深色或窄窗中查看服务、Token、共享条目和更新
- **THEN** 复制操作靠近对应值，吊销操作可辨，长值不遮住操作，审批模式提示、更新入口和安装确认保持可达

### Requirement: Effective terminal appearance preview

外观设置 MUST 将可辨认的主题选项与终端样例放在同一区域，样例反映有效的终端配色、字体、字号与光标样式，且不创建 Session。

#### Scenario: 在窄窗选择模式

- **WHEN** 用户以默认设置在 360×600 打开外观
- **THEN** 首屏可见三种模式、选中标记、预览和核心配色开关，选中标记和键盘焦点可分别辨认

#### Scenario: 核对已保存外观

- **WHEN** 用户更改终端字号、字体、光标或配色，包括将字号调至 26 或保存失败
- **THEN** 预览随生效值更新，保留错误及可修正的输入，内容可读且不遮挡其他控件，样例不会写入 PTY
