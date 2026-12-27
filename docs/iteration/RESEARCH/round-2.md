# 第 2 轮调研 · 找到已共享的终端，只撤销其中一个

沿用[上轮](round-1.md)的三个同名 Shell。设服务 A 和构建监听器 B 已共享，编辑器 C 私有，当前焦点在 C。用户要找出 A、B，认出 B，停止 B 的实时共享，再确认 B 仍可本地使用、A 仍共享、C 仍私有。以下为公开资料核对，访问日均为 2026-12-28。

## 产品事实

### VS Code Live Share · 从共享清单定位

- 主持人在 Live Share 视图打开 `Shared Terminals`，选一行即可聚焦对应终端。官方截图中，分组显示数量，行写着 `bash (Read/write)`，终端选择器另标 `1: bash [Shared]`。`Participants` 单独列出协作成员，截图只展示一个共享终端。[操作指南，2022-01-25](https://learn.microsoft.com/en-us/visualstudio/liveshare/use/share-server-visual-studio-code#share-a-terminal) · [清单](https://learn.microsoft.com/en-us/visualstudio/liveshare/media/vscode-shared-terminal-focus.png) · [终端](https://learn.microsoft.com/en-us/visualstudio/liveshare/media/vscode-share-terminal-up.png)
- 指南称默认不共享，手动 `Share Terminal` 会新建终端。安全参考称 VS Code 默认自动只读共享。2026-04-07 发布的 1.1.122 将 `liveshare.autoShareTerminals` 默认值声明为 `true`，说明为自动只读共享。需另核对 C 是否私有。只读协作中无法把 B 提升为读写，读写授权覆盖所有参与者。[安全参考，2022-01-22](https://learn.microsoft.com/en-us/visualstudio/liveshare/reference/security#sharing-a-terminal) · [版本](https://marketplace.visualstudio.com/items?itemName=MS-vsliveshare.vsliveshare) · [清单与菜单条件](https://ms-vsliveshare.gallery.vsassets.io/_apis/public/gallery/publisher/MS-vsliveshare/extension/vsliveshare/1.1.122/assetbyname/Microsoft.VisualStudio.Code.Manifest)
- 主持人可在 B 行点叉号，指南称 `Unshare terminal`，1.1.122 英文命令为 `Remove Terminal`。误授写权限时另有 `Make Read-Only`，仍允许观看。指南写明所有人断开该终端，扩展含带终端 ID 的停止共享活动文案。资料未确认主持人一定看到提示，也未确认原 Shell 存续。[发布包内 `extension/package.nls.json` 与 `extension/src/localizeCallback.nls.metadata.json`](https://ms-vsliveshare.gallery.vsassets.io/_apis/public/gallery/publisher/MS-vsliveshare/extension/vsliveshare/1.1.122/assetbyname/Microsoft.VisualStudio.Services.VSIXPackage)

### Warp · 从标签追到具体窗格

以下核对手动共享的本地终端，源码为 2026-12-25 的 `1ee63fe`，发行版对应关系未知。官方指南以运行 Agent 的终端为例，窗格菜单发起共享，可选历史起点。参与者须登录，获得编辑权后可执行命令。[指南，2026-12-15](https://docs.warp.dev/agents/local-agents/session-sharing/)

- 横向标签的共享图标表示其中至少一个窗格共享，未保存的代码改动等指示可优先显示。进入标签后看窗格标题栏的共享图标，悬停参与者头像可核对姓名。`Make viewer` 只收回该人的编辑权。[标签条件](https://github.com/warpdotdev/warp/blob/1ee63fe1878495b0a28875e95e1531d5cbb349a5/app/src/tab.rs#L1182-L1216) · [窗格标记](https://github.com/warpdotdev/warp/blob/1ee63fe1878495b0a28875e95e1531d5cbb349a5/app/src/terminal/view/pane_impl.rs#L311-L333) · [头像菜单](https://github.com/warpdotdev/warp/blob/1ee63fe1878495b0a28875e95e1531d5cbb349a5/app/src/terminal/shared_session/participant_avatar_view.rs#L156-L182)
- 在 B 的窗格菜单选 `Stop sharing session`。标签菜单的 `Stop sharing` 绑定该标签内聚焦的共享窗格，`Stop sharing all` 覆盖整张标签。焦点在 C 时，菜单可同时出现 `Share session` 和 `Stop sharing all`。[窗格菜单](https://github.com/warpdotdev/warp/blob/1ee63fe1878495b0a28875e95e1531d5cbb349a5/app/src/terminal/view/pane_impl.rs#L657-L704) · [标签菜单](https://github.com/warpdotdev/warp/blob/1ee63fe1878495b0a28875e95e1531d5cbb349a5/app/src/tab.rs#L481-L530)
- 结束后 B 插入 `Sharing ended`，刷新窗格菜单，观看方输入区变为仅可选择文本。指南说明实时访问立即结束，云端数据自创建起约一周到期。空闲警告时可继续共享，超时另有原因提示。[结束处理](https://github.com/warpdotdev/warp/blob/1ee63fe1878495b0a28875e95e1531d5cbb349a5/app/src/terminal/view/shared_session/view_impl.rs#L910-L943) · [条幅](https://github.com/warpdotdev/warp/blob/1ee63fe1878495b0a28875e95e1531d5cbb349a5/app/src/terminal/view/inline_banner/shared_sessions.rs#L93-L124) · [空闲处理](https://github.com/warpdotdev/warp/blob/1ee63fe1878495b0a28875e95e1531d5cbb349a5/app/src/terminal/view/shared_session/view_impl.rs#L1021-L1040) · [保留期限](https://docs.warp.dev/agents/local-agents/session-sharing/#stopping-a-share)

### Zellij 0.46.2 · 逐个核对当前会话

- 默认按 `Ctrl+O` 再按 `w`，按名称搜索、预览窗格，Enter 切入已有会话。再按 `Ctrl+O`、`s` 查看共享。浏览器访问需登录令牌，只读令牌只能观察。共享单位是整个 Zellij 会话，A、B 在同一会话的两个窗格时无法单独停止 B 的共享。[发布，2026-12-23](https://github.com/zellij-org/zellij/releases/tag/v0.46.2) · [会话管理](https://zellij.dev/documentation/session-manager-alias.html) · [浏览器权限](https://zellij.dev/documentation/web-client.html)
- 共享页分列 `Web server` 和 `Current session`。若 B 独占会话，服务在线且 B 已共享时可从 URL 核对名称。在 `Current session: SHARING` 下按空格，成功后显示 `NOT SHARING`，断开该会话的 Web 操作者和观察者。误停可再按空格，`SHARING IS DISABLED` 时切换无效。`Ctrl+C` 停的是整个 Web 服务。[共享页](https://github.com/zellij-org/zellij/blob/v0.46.2/default-plugins/share/src/main_screen.rs#L136-L201) · [状态与地址](https://github.com/zellij-org/zellij/blob/v0.46.2/default-plugins/share/src/ui_components.rs#L498-L614) · [按键](https://github.com/zellij-org/zellij/blob/v0.46.2/default-plugins/share/src/main.rs#L172-L204) · [断开范围](https://github.com/zellij-org/zellij/blob/v0.46.2/zellij-server/src/lib.rs#L5387-L5437)

## 用户原帖与后续核对

- **Live Share**（2020-10-26，版本未知）。highpost 反映自动共享后还得手动改成读写，希望默认可写。另一位贡献者 michaelrkn 则特意补充文档，强调访客取得与主持人相同的终端权限。两者关注的分别是操作成本和授权范围。[用户原帖 #109348](https://github.com/microsoft/vscode/issues/109348) · [文档修改，2020-05-28](https://github.com/microsoft/live-share/pull/3586)
- **Warp**（2026-05-01，`v0.2026.04.27.15.33.preview_02`）。用户 `0009-0009-1013-986X` 报告共享失败后，右键仍出现复制链接。8 月 10 日合入修复，后续源码在链接不可用时禁用复制。原帖记录的是历史故障。[原帖 #9736](https://github.com/warpdotdev/warp/issues/9736) · [修复](https://github.com/warpdotdev/warp/commit/f858ae4b87e36d1cd7f8d04d9681a45aa44d93cb) · [右键菜单](https://github.com/warpdotdev/warp/blob/1ee63fe1878495b0a28875e95e1531d5cbb349a5/app/src/terminal/view/shared_session/view_impl.rs#L1959-L1986)
- **Zellij**（2026-03-23，0.44.0）。har7an 报告在端口 80、443 上，插件短暂显示运行后又显示未运行，浏览器仍可连接。imsnif 回复可用 `zellij web --status` 复核服务。此检查只回答服务是否运行，0.46.2 是否复现未知。[原帖 #4888](https://github.com/zellij-org/zellij/issues/4888) · [回复](https://github.com/zellij-org/zellij/issues/4888#issuecomment-4109103984)
- **Zellij**（2026-12-11，Linux 0.46.1）。soderluk 从桌面启动，按 Enter 后仍显示 `NOT RUNNING`，按空格却同时看到 `SHARING` 和服务离线提示。divens 在 Windows 未复现，作者随后称日志无新增记录。原因未定。[原帖 #6127](https://github.com/zellij-org/zellij/issues/6127) · [12 月 12 日回复](https://github.com/zellij-org/zellij/issues/6127#issuecomment-7661097667) · [12 月 15 日作者追述](https://github.com/zellij-org/zellij/issues/6127#issuecomment-7726400323)

## 体验推断与缺口

Live Share 能先缩小到 A、B，但同名同权限时仍可能要逐个聚焦看输出。Warp 中 A、B 若在同一标签，停掉 B 后 A 足以让标签继续显示共享图标，判断结果要看 B 的结束条幅和 A 的当前标记。Zellij 的 `SHARING` 说明当前会话允许共享，实际能否连接还取决于服务状态。

在 Synapse Term 中，隐藏或收到新输出都不改变 Sharing。上述参与者头像无法证明哪个本机外部客户端持有 Share Text。未找到用户亲述从三个同名终端中只撤销一个的完整过程，也未实测撤销失败后的提示、同名项读屏辨认或 A、B、C 三项的最终状态。[领域边界](../../../CONTEXT.md) · [显式共享](../../adr/0014-reintroduce-embedded-mcp-server.md)
