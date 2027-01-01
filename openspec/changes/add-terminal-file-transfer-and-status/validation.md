# 验证记录

日期：2027-01-01。Change：`add-terminal-file-transfer-and-status`。已完成任务：1.1 固定候选源码研究与 1.2 Linux 部署及双向检查研究；实际前提、结果与限制见下文。

本文记录固定候选的版本、许可、摘要、实例握手、取消、文件创建、路径检查与适配结论，以及后续 Linux 自举研究的首次失败和最终实际结果。本 Change 已完成 **2/49**：1.1、1.2，其余 47 项未完成。研究结论以实际普通用户、工具链、Shell 和文件系统条件为前提，不等同于文件传输功能、通用目标部署或生产验收完成。

**尚未选定生产组件。** 固定的是研究候选，不是生产依赖、部署模板或最低平台条件。Linux、macOS、Windows 三平台范围保持，任何平台未经实际验证都不能视为完成，也不能用“整个平台不可用”缩减验收范围。

## 本次证据范围

下段保留任务 1.1 源码研究交付时的历史范围；其中未取依赖、未编译或未运行的陈述只限该阶段。同日后续已取回固定依赖、完成独立离线构建、PTY 明文重建及第二次完整 bootstrap，见[Linux 部署研究续录](#linux-部署研究续录)。后续事实不回写为 1.1 当时已做过的实验；分段证据与最终集成结果分别记录。

源码研究部分仅使用公开官方 HTTPS 原件、只读 tag 查询、源码归档检查和逐行阅读，依据为同日研究记录及其 `REPORT.md`、`SOURCE-MANIFEST.json`。该部分未取得或运行 release 二进制，未安装依赖、编译或运行 Go 源码，未启动端口，也未做 PTY、传输、文件系统或部署试验。另有同日独立文件层实验，其结果和限制见[有限文件层实验附录](#有限文件层实验附录)；本文整理未重跑这些实验。来源原件、清单、脚本和原始结果留在本机忽略的证据目录，本文只保留脱敏技术结论及可复核的脚本、结果摘要。

## 固定来源、版本与归档

官方项目为 `trzsz/trzsz-go`；模块声明及版本常量分别见 [go.mod:L1–3](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/go.mod#L1-L3)、[trzsz/version.go:L25–27](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/version.go#L25-L27)。

源码研究通过公开 HTTPS 执行以下只读查询，原始标准输出保留在本机证据目录：

```sh
git -c credential.helper= -c core.askPass= ls-remote https://github.com/trzsz/trzsz-go.git refs/tags/v1.2.2 'refs/tags/v1.2.2^{}'
```

查询只返回 tag 直接引用，值为 `6ba16f37ff364c15cc97789ee6db1fc57a63623c`，没有 peeled 引用；本次观测为直接指向该 commit 的 tag。该来源查询未 fetch 或更新本地 refs。固定源码版本为 **trzsz-go v1.2.2 / 6ba16f37ff364c15cc97789ee6db1fc57a63623c**。

| 官方取回对象                                                                                                               | 实测字节数 | 实测 SHA-256                                                       |
| -------------------------------------------------------------------------------------------------------------------------- | ---------: | ------------------------------------------------------------------ |
| [固定 SHA 源归档](https://codeload.github.com/trzsz/trzsz-go/tar.gz/6ba16f37ff364c15cc97789ee6db1fc57a63623c)              |      99772 | `679dd225e85e54a37c879c498b4a2ab643107b759ace69850a2c096786612f9f` |
| [tag 源归档](https://codeload.github.com/trzsz/trzsz-go/tar.gz/refs/tags/v1.2.2)                                           |      99745 | `fdff38d10095adc69ec9915fc7544ced895af7260669765054d6527be33e787c` |
| [固定 SHA LICENSE 原件](https://raw.githubusercontent.com/trzsz/trzsz-go/6ba16f37ff364c15cc97789ee6db1fc57a63623c/LICENSE) |       1080 | `30fbfa725e8534e0f14891463caa18acf797242ed834801b74d2fdb8476b7eda` |

取回时间为 2027-01-01 UTC；各成功请求的实际 URL、HTTP 200、响应头、时间、长度和摘要均已保存。官方 GitHub API 首次 GET 返回 403 rate limit exceeded，未重试；版本映射改用 HTTPS ls-remote，不把未取得的 API 元数据写成已验证。

两份归档的顶层目录分别为 `trzsz-go-6ba16f37ff364c15cc97789ee6db1fc57a63623c` 和 `trzsz-go-1.2.2`。二者 PAX comment 都是该 commit。去除顶层目录名后，逐项路径、类型、模式及文件内容完全一致：**65 个普通文件、11 个目录，共 76 项**，普通文件内容合计 480653 B；未发现链接或其他归档成员类型。99772 B / `679dd2…f9f` 对应固定 SHA 归档，不能套用到 tag URL 的压缩包。

另从固定 SHA 的 raw.githubusercontent.com 取回本文引用的 12 份 Go 源文件，加 LICENSE、go.mod 共 14 份原件，逐字节与归档对应文件比较一致；下文行号按这些原件核对。归档摘要、PAX comment 和 HTTPS 来源链只用于固定研究材料和复核一致性，不构成发布者签名或任何二进制验收结论。

## 许可边界

候选仓库根 LICENSE 是 **MIT License**，版权主体为 The Trzsz Authors，年份 2022–2026；复制或分发适用部分时须保留相应版权和许可声明，见 [LICENSE:L1–21](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/LICENSE#L1-L21)。本次核对了原始许可全文及其归档一致性。

下段同样保留 1.1 交付时的范围；后续已完成固定依赖声明的事实盘点，详见[依赖声明盘点与未闭合项](#依赖声明盘点与未闭合项)，尚未裁定全部许可适用性或可分发性。

**依赖许可未审。** 根 [go.mod:L5–46](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/go.mod#L5-L46) 声明直接及间接依赖，且 [go.mod:L1–3](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/go.mod#L1-L3) 声明 Go 1.26.0。本次没有下载依赖、审核各依赖许可证、核对最终链接集合或检查发行二进制的随附声明。根源码的 MIT 结论不能扩展为“所有依赖或最终生产组件许可已通过”，Go 工具链声明也不等于目标平台部署条件已验证。

## 固定源码发现与适配影响

下列“缺少”结论限于所列传输入口、协议结构及文件调用路径的静态检查。适配项是已批准设计要求，尚未完成生产实现与完整验证；附录仅提供独立文件层原语的有限实验。

| 编号 | 源码事实及结论                                                                                                                                                                                                                                                                | 精确官方固定 SHA 证据                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | 对适配的影响                                                                                                                                                                                                                                      |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F01  | 两个入口的 uniqueID 都由 `(UnixMilli() % 10e10) * 100` 加 Windows/tmux 后缀形成。触发串有方向、版本、ID、端口；时间 ID 不是本次操作随机响应标记。                                                                                                                             | [trzsz/trz.go:L168–191](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/trz.go#L168-L191)；[trzsz/tsz.go:L158–175](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/tsz.go#L158-L175)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 目标单用途组件需要接受本次随机标记，在开放数据流前返回与本次操作匹配的响应；不能凭旧触发串、时间 ID 或版本号签发文件资格。标记按 design 用于防串线和重放，不作为密码学主机身份。                                                                  |
| F02  | ACT 是语言、版本、确认、换行、协议及能力协商；CFG 是传输选项。所审结构和生成路径未携带本次 operation 随机标记、实际 OS、身份或 cwd 的绑定响应；`lang=go` 或 Windows 格式提示不能替代这些事实。                                                                                | [trzsz/transfer.go:L57–85](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L57-L85)；[trzsz/transfer.go:L575–645](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L575-L645)；[trzsz/transfer.go:L648–701](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L648-L701)                                                                                                                                                                                                                                                                                                                                                                                                                  | 两端增加受限实例握手和目标比较；相对路径只按本次响应目录解析。不把相同工具名称/版本判为符合本 Change 的兼容实现。                                                                                                                                 |
| F03  | trz、tsz 都在发触发串、接收 ACT 前尝试 `listenForTunnel()`；它调用 `net.Listen("tcp", "127.0.0.1:0")`，成功后进入 accept 流程。`ACT.tunnel=false` 仅不切换到 tunnel writer，不阻止之前的 listen，也未在 false 分支关闭 listener。                                             | [trzsz/comm.go:L1113–1118](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/comm.go#L1113-L1118)；[trzsz/trz.go:L183–222](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/trz.go#L183-L222)；[trzsz/tsz.go:L173–206](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/tsz.go#L173-L206)；[trzsz/transfer.go:L624–645](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L624-L645)                                                                                                                                                                                                                                                                                           | 已批准传输不创建新网络端点。必须在目标组件的构造/入口处禁止监听，并在本地适配器禁用 tunnel 连接；仅由 Main 发送 tunnel=false 无法满足。监听失败时端口为 0，也不能据此证明其他环境没有创建端点。                                                   |
| F04  | 上游支持文本编码路径，`-b` 是单独选项；CFG 在 tunnel 成功时会启用 binary，fork 也依赖协商。文本模式和 quiet 都是传输选项，不能补出身份、权限或终态保证。                                                                                                                      | [trzsz/comm.go:L113–124](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/comm.go#L113-L124)；[trzsz/transfer.go:L648–674](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L648-L674)；[trzsz/transfer.go:L528–539](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L528-L539)；[trzsz/pipeline.go:L544–562](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/pipeline.go#L544-L562)                                                                                                                                                                                                                                                                           | 两端固定文本安全路径，禁止网络 tunnel、后台 fork、自动覆盖/续传，拒绝不符合允许配置的响应；文件内容可编码，执行命令与完整引导仍须明文，部署模板另验。                                                                                             |
| F05  | 普通 NAME 接收分支直接创建文件；实际协议 3/4 的 NAME 也先 `createDirOrFile(..., false)` 再返回名称/大小。底层 `OpenFile` 打开的是最终路径；完整性比较发生在之后。                                                                                                             | [trzsz/transfer.go:L1209–1239](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L1209-L1239)；[trzsz/append.go:L332–369](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/append.go#L332-L369)；[trzsz/transfer.go:L1021–1075](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L1021-L1075)；[trzsz/transfer.go:L1305–1358](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L1305-L1358)                                                                                                                                                                                                                                                           | 两端接收均须改为本次操作专属临时文件，验证完成后逐文件发布。不能把 NAME 的 SUCC 或提前出现的最终文件当作传输成功。                                                                                                                                |
| F06  | 默认并非无条件覆盖：getNewName 会先 Lstat 查找空名并自动加后缀。但查名与 OpenFile 分离，创建没有 O_EXCL；旧协议可能 O_TRUNC，协议 3/4 在目标非空时还可走前缀比较后截断/续传。不存在本 Change 要求的验证后原子无覆盖发布步骤。                                                 | [trzsz/comm.go:L438–461](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/comm.go#L438-L461)；[trzsz/transfer.go:L1051–1075](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L1051-L1075)；[trzsz/transfer.go:L1121–1141](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L1121-L1141)；[trzsz/append.go:L259–328](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/append.go#L259-L328)                                                                                                                                                                                                                                                                       | 保留默认无覆盖意图，但需替换接收提交层：最终提交必须抵抗并发同名，冲突交由本次实例的跳过/换名决定；禁止把未知旧文件自动纳入续传。尚未锁定生产原语；只有附录所列 Linux/tmpfs、单 basename 与已持有 rootfd 的有限实验，不能据此完成平台文件层验证。 |
| F07  | 已有逐级名称检查：拒绝空、点、父级、两种分隔符、NUL、绝对/卷路径；Windows 分支还拒绝 ADS、设备名（含扩展名）、尾随点/空格等。不能声称上游“没有路径校验”。该函数未实行 Unix 路径的完整控制字符策略，也未提供完整大小写/Unicode 冲突发布协议。                                  | [trzsz/comm.go:L511–560](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/comm.go#L511-L560)；[trzsz/transfer.go:L1144–1152](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L1144-L1152)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 保留这些校验并补齐目标文件系统规则、控制字符拒绝及换名后重验。现有文件的初始 Lstat 可发现部分碰撞，仍不能替代最终提交竞态和三平台名称矩阵验证。                                                                                                   |
| F08  | 根目录是字符串 rootPath；范围函数明确不解析链接。文件/目录先 Lstat，再可能 Remove/Chmod，之后按路径 OpenFile/Mkdir，未持有用于约束逐级访问的目录句柄。发现链接后删除也不是逐项跳过策略。                                                                                      | [trzsz/transfer.go:L1017–1118](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L1017-L1118)；[trzsz/transfer.go:L1305–1310](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L1305-L1310)；[trzsz/comm.go:L487–508](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/comm.go#L487-L508)                                                                                                                                                                                                                                                                                                                                                                                                              | 字符串相对范围检查只覆盖词法路径；需要目录句柄约束和各平台链接/reparse 检查，保护父目录迁移及检查后替换。不得把 Lstat 后再打开视为已经抵抗竞态；默认保留已有对象。                                                                                |
| F09  | 发送端起始与子项使用 os.Stat，目录用 EvalSymlinks 做已访问目录去重；实际文件随后按 AbsPath 重新 os.Open。会解析并跟随链接；去重不等于不跟随。特殊文件会返回错误，未形成要求的逐项跳过结果。                                                                                   | [trzsz/comm.go:L356–423](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/comm.go#L356-L423)；[trzsz/append.go:L241–256](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/append.go#L241-L256)；[trzsz/archive.go:L106–127](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/archive.go#L106-L127)                                                                                                                                                                                                                                                                                                                                                                                                                            | 两端发送层都须使用不跟随链接的有界枚举与受约束打开，并逐项报告链接/特殊文件的跳过原因；仅在本地 Main 预检查无法约束目标 tsz 的遍历与之后的打开。                                                                                                  |
| F10  | 目录 Readdir(-1) 一次取齐，递归追加 sourceFile 列表和 visitedDir；该函数打开的目录 fileObj 没有显式 Close。协议 4 还保存 SubFiles 并预先生成全部子项 Header。未见项数、深度、元数据字节或目录句柄配额。                                                                       | [trzsz/comm.go:L356–423](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/comm.go#L356-L423)；[trzsz/archive.go:L81–93](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/archive.go#L81-L93)；[trzsz/archive.go:L172–185](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/archive.go#L172-L185)                                                                                                                                                                                                                                                                                                                                                                                                                              | 分页枚举、及时关闭句柄、计入元数据和状态保留预算，超限明确终止；10,000 项/128 层等 design 门槛仍须压力验证。这里没有声称实测到句柄泄漏或平台耗尽。                                                                                                |
| F11  | 数据路径已有分块、ACK 和队列背压：普通发送逐块等待，pipeline 按 32 KiB 读取并使用固定容量队列。因此不能说“把整个文件读入内存”或“所有队列无限”。但默认最大块 10 MiB、可配至 1 GiB；ACK 槽位计数不是 1 MiB 字节窗口；输入队列达 10,000 段。                                     | [trzsz/transfer.go:L887–935](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L887-L935)；[trzsz/pipeline.go:L504–541](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/pipeline.go#L504-L541)；[trzsz/pipeline.go:L42–42](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/pipeline.go#L42-L42)；[trzsz/pipeline.go:L653–698](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/pipeline.go#L653-L698)；[trzsz/comm.go:L113–159](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/comm.go#L113-L159)；[trzsz/buffer.go:L33–49](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/buffer.go#L33-L49) | 必须按字节计量未确认窗口、单操作及应用总预算，给读/解码/写盘/发送统一背压。小文件可以往返不能证明大文件、慢消费者和多 Session 的预算合格。                                                                                                        |
| F12  | readLine/readBinary 没有按 design 限帧；decodeString 对 base64/zlib 解码后以 io.Copy 累积到 bytes.Buffer。pipeline 用 zstd.NewReader 默认选项，虽每次读 32 KiB，却未在此设定应用规定的解压后预算；archive header 在换行前持续追加，随后也走 decodeString。                    | [trzsz/buffer.go:L110–162](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/buffer.go#L110-L162)；[trzsz/comm.go:L200–214](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/comm.go#L200-L214)；[trzsz/pipeline.go:L304–309](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/pipeline.go#L304-L309)；[trzsz/pipeline.go:L946–995](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/pipeline.go#L946-L995)；[trzsz/archive.go:L196–223](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/archive.go#L196-L223)                                                                                                                                      | 编码长度、解压输出、元数据和帧残留都要在分配/写盘前限制。只关闭文件压缩并不能限制仍经 zlib 的控制消息；未检查依赖内部默认值，不把 zstd 库描述为绝对无限。                                                                                         |
| F13  | stop 会撤销本地标志并停止 buffer；cleanInput 按最后输入时间等待静默，持续输入可延长等待；serverExit 静默 500 ms 后恢复终端并写普通文本。quiet 只描述隐藏进度，EXIT 只是字符串消息。两个 CLI 入口的传输协程错误经 serverError 处理后，主函数仍可返回 0。                       | [trzsz/transfer.go:L285–305](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L285-L305)；[trzsz/transfer.go:L342–352](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L342-L352)；[trzsz/transfer.go:L718–754](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L718-L754)；[trzsz/comm.go:L113–122](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/comm.go#L113-L122)；[trzsz/trz.go:L219–234](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/trz.go#L219-L234)；[trzsz/tsz.go:L203–218](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/tsz.go#L203-L218)         | quiet、静默间隔、Cancelled/Stopped 文本和进程退出码，都不能单独作为匹配本次实例的可信结束证据。需绝对取消期限、实例结束响应、有限残留分类；无法证明边界时进入输出不可用，不能退回普通 Sharing 文本或靠提示符恢复。                                |
| F14  | 上游确有数据完整性比较与对应 SUCC/onDone，而不是完全没有完成协议。但默认协议 4 会把同一顶层目录子项组为 archive；子文件边读边创建，组的数据完成后才核对 digest。localNames/remoteNames 是去重名称列表，首个错误可直接返回 nil,error，并非逐项成功/跳过/失败/取消/未确认账本。 | [trzsz/transfer.go:L938–1000](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L938-L1000)；[trzsz/transfer.go:L1288–1302](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L1288-L1302)；[trzsz/transfer.go:L1305–1361](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L1305-L1361)；[trzsz/archive.go:L81–93](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/archive.go#L81-L93)；[trzsz/archive.go:L216–239](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/archive.go#L216-L239)                                                                                                                      | 适配需取得逐文件验证、无覆盖发布和匹配确认后才报告成功；确认丢失用未确认，批次失败保留已经确认提交的文件。不能直接照搬 archive 的整体 digest 当逐文件原子发布证据。                                                                               |
| F15  | createdFiles 记录路径；删除选项按路径 os.Stat/os.RemoveAll 清理，记录项来自最终文件/目录创建路径。它没有证明当前对象仍属于本次操作，也不区分本 Change 的已提交成功文件与临时文件。                                                                                            | [trzsz/transfer.go:L757–795](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L757-L795)；[trzsz/transfer.go:L1017–1075](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L1017-L1075)；[trzsz/transfer.go:L1109–1118](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L1109-L1118)；[trzsz/comm.go:L690–696](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/comm.go#L690-L696)                                                                                                                                                                                                                                                                   | 不继承通用“停止并删除全部”行为。清理只限可确认归属的临时对象；保留已提交文件及已确认结果，环境失效后不追加删除命令，未确认与已知残留分别汇总。                                                                                                    |

## 适配裁决与预算对照

源码事实支持“**本地适配器与目标单用途组件两端均需受限适配**”。这不是仅给 Main 增加包装即可满足的候选：目标 trz 自行监听并接收落盘（F03/F05/F08），目标 tsz 自行遍历并打开文件（F09/F10）；本地上游 filter 同样调用这些发送/接收路径，见 [trzsz/filter.go:L499–580](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/filter.go#L499-L580)。Main 无法用本地路径检查替换目标侧文件操作，也无法用事后的 ACT 撤销先前的 listen。

后续可验证的适配职责应保持在 design 的现有包边界内：SessionActor 统一实例资格、撤销及输出隔离；session-runtime 的受限适配器承担有界协议和注入文件能力；Main 只组合资源、可信选择与受限 IPC；目标单用途前台组件返回本次环境事实，禁止网络端点并执行安全文件层。Renderer 不获得路径权限、流、原始协议或内部资格；MCP 不新增文件工具。此处只记录义务，尚未选择 fork、内部库、包装模板或最终实现方式。

| design 初始门槛                             | 此源码检查得到的差距                                                                                                     | 证据                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 编码帧 128 KiB；解压后 512 KiB              | 行累积、zlib io.Copy、archive header 缺少对应限额。zstd 流不能只靠每次 32 KiB 读取证明累计/帧限额。                      | F12                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 未确认窗口 1 MiB                            | 默认允许 10 MiB 块，ACK 是槽位与数据长度校验，尚无该字节预算。                                                           | F11                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 单操作 16 MiB；应用合计 128 MiB             | 10,000 段输入队列不符合统一预算。其读取来源每段分配 32 KiB，单输入队列容量量级约 312.5 MiB；这是容量计算，不是内存实测。 | F11；[trzsz/comm.go:L672–687](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/comm.go#L672-L687)                                                                                                                                                                                                                                                                                       |
| 目录 10,000 项、128 层，含元数据内存        | Readdir(-1)、递归列表、SubFiles/Header 及句柄寿命没有这些上限。                                                          | F10                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 状态每页 200 项且 32 KiB；进度至多 10 次/秒 | 名称列表/逐块回调并非本 Change 的有界状态分页；pipelineShowProgress 直接转交每次 step。                                  | F14；[trzsz/pipeline.go:L770–780](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/pipeline.go#L770-L780)                                                                                                                                                                                                                                                                               |
| 握手 30 秒；无进展 60 秒；取消终结 5 秒     | recvAction 传 nil timeout；chunk timeout 默认 20 秒、允许 <=0，cleanInput 是可被新输入延长的静默等待，不是绝对取消期限。 | F13；[trzsz/transfer.go:L624–625](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L624-L625)；[trzsz/comm.go:L121–122](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/comm.go#L121-L122)；[trzsz/transfer.go:L542–546](https://github.com/trzsz/trzsz-go/blob/6ba16f37ff364c15cc97789ee6db1fc57a63623c/trzsz/transfer.go#L542-L546) |

快照 10 秒与安装流程 10 分钟也是 design 的初始时间预算；本次传输源码研究未覆盖对应采集或部署实现，尚无实际验证证据。以上数值均未取得压力试验支持，没有锁定为生产预算。任务 1.8 保持未完成。

## 有限文件层实验附录

以下摘录自 2027-01-01 的独立文件层实验报告，只验证 **Linux/tmpfs、单 basename、已持有 rootfd** 的受限原语。该实验独立于上文静态源码研究，没有集成候选协议、应用或 PTY；任务 **1.7、6.3 均保持未完成**。

### 方法与可复核脚本摘要

实验脚本为 `fs_supported.py`，SHA-256 为 `fd40f574ce17de642fad261664caa13bc702999d2208fe0c7bde989bf14a3ab7`。原脚本及结果保留在忽略的证据目录；这里只记录可复核的入口与断言，不提交脚本、环境日志、inode 或主机信息。

顶层入口是 `python3 -I -B fs_supported.py run`：先以 `probe --parent /tmp` 和 `probe --parent /dev/shm` 探测现成文件系统，再以 `case --name <case> --parent <自建临时目录> --run-dir <结果目录>` 独立运行下表 8 个用例；资源用例另以 `resource-child --forbidden-fds <rootfd> <tmpfd>` 检查子进程未继承这两个描述符。脚本通过内容、对象保持、错误码与资源状态断言结果，不以进程退出 0 代替文件断言。本文没有重新运行这些入口。

发布步骤为：持有目录 rootfd，使用不带 `O_EXCL` 的 `O_TMPFILE` 创建未命名临时文件，写入并读回核对内容，再通过 `/proc/self/fd/FD` 和 `linkat(AT_SYMLINK_FOLLOW)` 向 rootfd 下的单个 basename 发布。没有采用覆写 rename 回退；目录 rename 仅用于自有根路径替换夹具。

### 探测与 8 个用例结果

- `/tmp` 所在 overlay 的一次 `O_TMPFILE` 探测返回 errno 95，Python 名称为 `ENOTSUP`，与 Linux `EOPNOTSUPP` 同值；未在那里尝试发布。这个结果仅限该次探测，不能推广到全部 overlay 或其他文件系统。
- `/dev/shm` 的 tmpfs 支持该次能力探测，随后用例均在自建临时目录内执行；没有安装、挂载、提权或修改服务。

| case               | 通过的内容与状态断言                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `success`          | 目标原先不存在；linkat 返回 0，62 B 的 H1 成功发布，关闭临时 FD 后再次读回一致。                                                     |
| `existing-file`    | 开始已有普通文件；linkat 返回 `EEXIST(17)`，原文件的 29 B、H2 及对象身份保持不变，未命名临时文件未被发布。                           |
| `late-file`        | 内容验证后、提交前创建同名普通文件；返回 EEXIST，原文件的 22 B、H3 及内容保持不变。                                                  |
| `late-symlink`     | 提交前创建同名 symlink；返回 EEXIST，链接及其文本不变，自有 referent 的 34 B、H4 保持不变。                                          |
| `root-replaced`    | 将自有根目录移走并在原路径放置替代根；linkat 返回 0，H1 进入旧 rootfd 指向的已移动目录，替代根无目标文件且其 22 B、H5 哨兵保持不变。 |
| `cancel`           | 临时文件 62 B、H1 已校验但未发布；关闭 FD 后检查为 `EBADF(9)`，没有 linkat、没有目标，目录为空。                                     |
| `invalid-basename` | 12 个无效名称在准备、发布边界共被拒绝 24 次；受测边界的文件能力调用为 0、文件 audit 事件为空。日志 I/O 在受测边界外。                |
| `resources`        | H1 校验后关闭而不发布；子进程中 rootfd、tmpfd 均为 EBADF，wait 后为 `ECHILD(10)`，FD 基线恢复。                                      |

12 个无效名称为：空串、`.`、`..`、`/absolute`、`../escape`、`nested/file`、`nested\file`、含 NUL、LF、TAB、DEL 的名称及 256 字节名称。它们只构成本实验的 basename 拒绝集，不构成 Windows 名称或三平台名称矩阵。

| 标识 | 内容用途                 | 字节数 | SHA-256                                                            |
| ---- | ------------------------ | -----: | ------------------------------------------------------------------ |
| H1   | 已验证载荷及成功发布内容 |     62 | `d16f2bda6403927af4d380e906e54f78f9ba4f561dbb98f881ae2ad40ecc7631` |
| H2   | 开始已有普通文件         |     29 | `cea447a96ca468a4862a89eab0616579774fb4c421db638bbd88d5327b1be29f` |
| H3   | 提交前出现的普通文件     |     22 | `c4e564b4160110f880a8a323846993f5ac6c44014b5c257b19e0a3e02ff64899` |
| H4   | 自有 symlink referent    |     34 | `067fa556693a8c29def002c9d7eb9721e8166ad1caffb03879e55ccf88fa5549` |
| H5   | 替代根的自有哨兵         |     22 | `6180bbfe17a1c344d2c11e126c87d942672fcbd95389bd108dee99bd21f09c93` |

合计 5 次 linkat：2 次发布并核对内容、3 次 EEXIST 且原对象保持不变。37 个实验 root、payload 与 readback FD 均关闭并立即检查 EBADF；10 个 worker 及 1 个资源子进程全部回收，没有超时，FD 基线恢复，自建 scratch 已删除。后续复读只重算了 21 份字节快照摘要，没有复测。

### 证据限制

根路径替换用例只证明旧 rootfd 保持指向原目录，没有写入替代根；**不能证明发布位置仍处于原可见路径内**，也不能代替选定根目录范围和多层目录移动防护。晚到文件及链接采用固定交错，没有并发压力或时序穷举。

此实验未证明多层目录约束、真实本地选择器、应用/PTY/网络集成、损坏载荷、本机写入失败、fsync/掉电持久性、Windows ADS/设备名/reparse point 或三平台适配。脚本的局部成功不能锁定生产原语；三平台安全文件层、完整取消与清理、逐文件提交和部署门槛仍按已批准设计继续验证。

## 具名临时文件的 overlay 有限实验续录

本节追加同日 `fs-next-plan` 的静态边界分析及 `fs-named-overlay` 的实际结果，不改写上文 tmpfs/O_TMPFILE 实验的历史范围。新实验在普通用户、实际 `/tmp` 所在的 overlay 文件系统内执行；旧 overlay 探测的 `O_TMPFILE` errno 95 不能推导为整个 Linux 不可用。本次普通具名临时文件取得了局部无覆盖发布证据，也实际观察到两个目录移动反例；**任务 1.7、6.3 仍未完成，规格没有放宽，生产原语或 Go API 均未选定。**

### 方法与固定脚本

脚本 `fixture.py` 的 SHA-256 为 `78b05e58af51e50916ad1868f9dc8f47fe6ff3b6da94ee01825b1bb28da3c7f2`。原件、`results.json` 和八份 case JSON 留在本机忽略证据区；这里只提交方法、固定摘要和脱敏断言，不提交实际 inode、PID 或自建路径。本次文档追加没有重跑脚本。

在自有 0700 staging 中，以 `O_RDWR | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC`、0600 模式建立普通具名临时文件，写入后保持 FD，并读回验证普通文件类型、内容和对象身份。目标目录用 `O_DIRECTORY | O_NOFOLLOW` 逐级打开并保持父 FD。发布源是由持有 FD 生成的受控 `/proc/self/fd/<held-fd>`，不接受远端提供 proc 路径；再以目的父 FD 和单个 basename 调用 `linkat(AT_SYMLINK_FOLLOW)`。最终目录项的创建是原子无覆盖点，临时名的清理是另一步，不使用覆盖 rename 回退，也没有调用 O_TMPFILE。实验中的 rename 仅用于自有对象的固定交错。

每项使用 34 B 固定载荷，SHA-256 为 `cbec502e6a7b3640a0e5386aff8a89d5b2410e79b72d2bd323f63a50c0333eee`；发布前验证、固定替换/移动动作、发布及读回通过顺序屏障安排。8 个 worker 各一次顺序执行，最多一个同时运行，没有重试。fixture 执行合计 **0.322537 s**，最长单项含启动/回收 **0.064406 s**；这是运行时长，不是全部准备耗时，也不抵销先前阶段的超时记录。

### 局部结果与目录移动反例

| case                                   | 实际发布调用                                  | 内容与对象断言、裁决                                                                                      |
| -------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 1 两层目录正常发布                     | linkat 返回 0                                 | 最终对象与已验证 FD 的身份及内容一致；关闭临时 FD 后再次读回一致。局部原语成立。                          |
| 2 提交前出现同名普通文件               | `EEXIST(17)`                                  | 原有对象身份和实际字节保持，没有覆盖。局部原语成立。                                                      |
| 3 提交前出现同名 symlink               | `EEXIST(17)`                                  | 链接对象、链接文本及实际 referent 的身份/字节均保持。局部原语成立。                                       |
| 4 临时源名被替换，原对象以 keep 名存续 | linkat 返回 0                                 | 从持有 FD 发布原对象；替换项未发布且内容保持，未按旧名误删。原 inode 仍至少有一个具名链接。局部原语成立。 |
| 5 枚举后中间层换为根内 symlink         | 未调用 linkat；目录 openat 返回 `ENOTDIR(20)` | 拒绝跟随该中间链接，真实目录内哨兵保持，没有发布。只证明该固定交错下的局部拒绝。                          |
| 6 根改名后，原可见名字建立替代根       | linkat 返回 0                                 | 文件仍进入旧根对象下的目录，替代根没有最终项。观察到反例，原可见路径性质不满足。                          |
| 7 打开父 FD 后将子目录移出根           | linkat 返回 0                                 | 根对象保持，但文件进入移出后的目录，已不在根的当前子树中。观察到反例，提交时根范围性质不满足。            |
| 8 完整接收但校验不符                   | 未调用 linkat                                 | 校验不匹配，无最终项、无发布。局部原语成立。                                                              |

合计六次 linkat：四次成功、两次 EEXIST。成功包括 case 6、7 的反例，不能把八项记成八项安全通过；脚本成功观察到预定反例也不等于被检验的规格性质成立。

为说明范围，以下 `R`、`S`、`a/b` 都是自有夹具的抽象名称。case 6 将根 R 改名后在原名创建替代根，已持有的父 FD 继续指向旧对象，文件落到已移动的旧根目录。case 7 更进一步：R 的对象身份未变，但打开 `R/a/b` 的父 FD 后，将 a 移到另一个自有目录 S；随后 linkat 成功，文件从 `S/a/b` 读回，R 下的 a 已不存在。保持普通目录 FD 链不能据此保证提交时目的目录仍属于所选根的当前子树；仅证明对象身份及内容保持不足以满足该范围要求。

`fs-next-plan` 对固定 Go 1.26.0 `os.Root` 原件的阅读属于静态分析，没有运行 Go 测试：Root 会跟随指向根内的符号链接，根移动后继续引用原目录对象，且不自动排除跨文件系统或特殊文件。因此不能把它直接当作规格要求的遍历跳过链接，或把对象跟随语义改称为原可见路径保证。此分析与上述 fixture 的实际目录移动反例分别记账；本节不新增 API 提议或方案选择。

### 前提、回收与未覆盖范围

此发布方式仍依赖 proc 可达、源与目的位于同一文件系统、硬链接策略及权限允许。case 4 将原临时对象移到 keep 名后保留至少一个链接，未证明普通具名源被删到 nlink=0 后仍可发布，不能套用 O_TMPFILE 的特殊条件。0700 staging 不隔离其他同 UID 进程；若其直接改写已打开 inode，持有 FD 本身不保证校验后的内容不再变化。

全部自有 FD 关闭后检查为 EBADF，FD 基线恢复；8 个 worker 均由父进程顺序回收，没有超时、自有子进程或 FD 残留。scratch 清理只处理已登记身份的自有对象，目录以 NOFOLLOW 打开并再核身份；没有发现归属不明项，scratch 已删除，残留为空。这些是该夹具的收尾证据，不是产品取消或生命周期集成验收。

范围仍限本环境 overlay、小载荷、有限深度与固定交错；没有验证任意并发、ENOSPC/EIO、本机写入故障、fsync/掉电持久性、完整下载流程、候选协议/PTY/应用集成或其他平台。没有安装、挂载、提权、联网、新端点或覆盖发布回退；目录移动阻塞不能归因为整个 Linux 不可用，也不能通过弱化已批准规格消除。

## 历史证据：原件缺失、当前不可复核

按存续活动台账保留历史陈述：曾有本机 Linux 禁网 PTY 四 case；上传与下载各 65536 B，两个方向各在约 1024 B 后取消、约 0.605 秒结束，并记录四个实验子进程已回收。这些数字不是本次重跑结果。

旧 /tmp 源码、validation 草稿、harness 与原始运行日志已随环境重启丢失，当前无法重新核对字节摘要、网络限制、计时起止、命令、子进程归属或清理结果。本次没有重建旧日志，没有把台账文本转写为伪原始日志，也不声称全部历史只有一次尝试；台账还曾注明更早一次来源不充分的运行。

这些历史陈述只供溯源，不作为当前可复核通过项，**不得据此完成 1.2 或其他任务**。它们也从未等价于明文离线普通用户部署、双向工具检查、目录安全、实例可信终结、三平台、多跳或生产验收。任务 1.1 的研究充分性只依赖本次新取回且可复核的源码，不依赖这段历史。

## Linux 部署研究续录

本节承接同日已接受的 `build-preflight`、`build-offline`、`plaintext-canonical-cr` 与 `dependency-licenses` 报告及其原件。各阶段的时间、输入和结论分别记录，不能把独立实验相加为完整部署成功。上文 1.1 与有限文件层实验的历史范围保持；本次仅续写文档，没有重新取依赖、编译、运行 PTY 或传输。

### 固定输入、开发前提与摘要

固定候选仍为 trzsz-go v1.2.2 / `6ba16f37ff364c15cc97789ee6db1fc57a63623c`。前置准备已从官方元数据核对并私有准备 Go 1.26.0 linux-amd64，工具归档 66,768,540 B，SHA-256 为 `aac1b08a0fb0c4e0a7c1555beb7b59180b05dfc5a3d62e40e9de90cd42f88235`。37 个固定模块归档及所需图元数据已经取回；模块源展开合计 120,847,204 B，解析只使用本地 file proxy 与固定 go.sum。go.mod/go.sum 未改，没有运行 generate、tidy、install 或依赖安装脚本。前置准备曾补齐固定图中缺失的模块元数据并纠正读取脚本，没有回退依赖版本。

这些是本机已有工具链下的开发研究前提，不表示普通用户目标原已有 Go，也未批准 Go 全工具链成为面向用户的最低条件。Linux/amd64/v1、CGO=0、无自定义 tags 的两个入口选择了 190 个包，其中 141 个标准库包、49 个非标准库包、28 个外部模块；选中源为 420 文件 / 5,333,209 B。该选择不等于完整交付包，不能据此删除未选中的 vendor、平台文件或声明。

| 封存对象                                | 范围                                                               | 固定摘要或边界                                                                                                      |
| --------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| 原候选完整源＋vendor                    | 1136 文件 / 16,501,758 B                                           | 按 `RESOURCE-AUDIT.json` 逐项路径、字节、SHA 核对；不是只有 420 个 Linux 编译输入                                   |
| 适配研究包                              | 1136 文件 / 16,501,793 B                                           | 规范源码清单 SHA-256：`34dedea9dc8a3305bb10909a6ec09a31d63a512a705eef0a68df9ecd4043281a`                            |
| 三 Go 文件研究差异                      | `trzsz/trz.go`、`trzsz/tsz.go`、`trzsz/transfer.go`，合计净增 35 B | 独立统一差异 SHA-256：`2fccef9d79b8e6a40ba9af321a3395999f2622b34f827c2e1a4412eeae6cf4ad`                            |
| 固定明文 serializer                     | `plaintext_stage.py`，22,263 B                                     | SHA-256：`565f93eff08942211953c041275d6eb366b33f3b1bb7d65eb01eab7398831061`                                         |
| `bootstrap-reviewed` 首次运行的历史预览 | 19,090,775 B / 2589 块，最长物理行 741 B                           | SHA-256：`1052ad8a92fae46d38e7cf0e8ce8b81336ce30babe59a9140754ff96a61c3121`；首次运行只发送其前缀，不能记为完整执行 |
| 首次历史预览的规范 JSON seal            | 绑定该次输入、差异、环境、工具和逐块摘要                           | SHA-256：`92eb5edd94c726916329ec6fdb9b42fd75981488c82f6ffbb3474d7cdca7d020`；不同于 seal 文件本身的字节摘要         |
| `bootstrap-crlf-final` 最终精确预览     | 19,090,797 B / 2589 块，另有 seal 注释                             | SHA-256：`c2cf23ad8516a5a6bdbecd3622288c3fc90e83d7d93352e52e113459d0c72a31`；与最终实发明文逐块及重构总字节一致     |
| 最终预览的规范 JSON seal                | 新封存实例、输入、环境与脚本 pin                                   | SHA-256：`5efa6770071dd541d9b7093f7340ce615ba1589595986ceebf25fccb39537d65`；不复用首次历史 seal                    |

原包与适配包都保留 21 个 CR、7 个无尾 LF 文件。适配差异仅在两个目标入口移除 listener/accept 与 fork 路径、限制 binary/fork/tunnel，并在协商入口拒绝相应配置；许可、go.mod/go.sum、vendor 字节保持。它没有把整个库或其他入口变成无网络组件，也没有完成实例/环境响应、安全文件层、无覆盖发布、链接防护、取消或全部预算适配。不能使用原包的构建产物或旧预览摘要替代适配包的首次完整运行。

### 已取得的分段结果

`build-offline` 在本机原生 x86_64 的子进程门禁下，以固定 vendor 完成两个原始 Linux 入口编译。有效 AF_UNIX 对照先成功、加过滤后拒绝，21 项网络相关调用在过滤子树及 fork→exec 后均按记录拒绝；x32 短命子进程取得预期终态。异 ABI 分支只有静态核对；部分无效参数在宿主本已被拒绝，不能归功于新增过滤器。父安全状态前后不变，内核未暴露过滤器数量，不声称实测了该数目。此门禁只支持本机研究结论，不是通用敌意代码沙箱。

| 原包入口 | 缓存                   | 退出 | 墙钟     | 采样进程组 RSS 峰值 | 产物字节数与 SHA-256                                                            |
| -------- | ---------------------- | ---- | -------- | ------------------- | ------------------------------------------------------------------------------- |
| trz      | 起始空缓存             | 0    | 31.829 s | 334.22 MiB          | 7,570,641 B；`791ef63cf9418c92868e16e6e490d37876d7554196a52b31c51bdf28fda30a03` |
| tsz      | 共享上次缓存，非冷构建 | 0    | 0.762 s  | 176.18 MiB          | 7,738,035 B；`7230e9dfc1ec68efd4bd5a8c4c677832c973792d2908ca222ac0dd4e0b8ee5a6` |

RSS 是约 250 ms 采样的进程组之和，含 driver、可能重复计算共享页，不是精确内存上界。两个产物仅静态解析为 ELF64/x86_64、无 PT_INTERP，当单连版本命令也没有执行；不能把这些摘要当作适配包产物或运行能力证据。两个源副本的 1136 项摘要保持，子进程与进程组按原件核对已回收。门禁准备曾纠正 PR_SET_SECCOMP 调用参数；首次自测在额外普通文件 FD 断言处停止，纠正后再测，失败原件保留，不能描述为全程首次即成功。

`plaintext-canonical-cr` 是另一项独立实验：在普通用户、Linux canonical PTY、已有 stty 的声明前提下，10 个 fixture 与原包 1136 文件各运行一次并逐路径、字节数、SHA 和直接字节比较通过。覆盖空文件、独立 CR、CRLF、UTF-8、无尾 LF、长行、引号、反斜杠及 Shell 求值字符；求值哨兵未出现，21 CR 与 7 个无尾 LF 保持。原包最长源行 1,664,600 B，经字面分块后最长物理输入行 732 B；命令流 18,853,092 B，PTY 输出 73,311 B，实验墙钟 6.904300 s。发送窗口不超过 8192 B、单写 1024 B、单读 4096 B。

该实验由同一 Shell 保存并恢复完整 termios，父侧未修改 TTY；发送内容时 ICRNL=0、ECHO=0，ICANON/ISIG/IEXTEN 保持，恢复后与初态一致。发送前曾补入真实 Shell 响应等待，不能以关闭回显前的 ECHO 冒充 ACK；没有失败运行重试。累计已测准备到启动为 463.580396 s / 480 s，但最初显式时钟之前的上下文读取未完整计入，不声称覆盖全部准备耗时。该实验没有构建、执行、source/import 候选或做双向传输，不能替代带门禁的完整自举。

### 依赖声明盘点与未闭合项

`dependency-licenses` 的最终 `REPORT.md`、`inventory.json`、`INPUTS-AFTER.json` 已接受为事实证据。37 个模块/版本与固定归档一致，共发现 54 项 LICENSE/COPYING/NOTICE/AUTHORS/PATENTS 原件；46 项与 vendor 对应路径逐字节一致，8 项在 vendor 对应路径不存在。完整原文、归档 member、路径、SHA 和条款记录留在本机证据区，本文不复制第三方源码或完整许可资料包。

8 项差异均来自 compress 的 Linux 未选中目录：`gzhttp/LICENSE`、`internal/lz4ref/LICENSE`、`s2/LICENSE`、`s2/cmd/internal/filepathx/LICENSE`、`s2/cmd/internal/readahead/LICENSE`、`snappy/AUTHORS`、`snappy/LICENSE`、`snappy/xerial/LICENSE`。对应目录的 Linux 选中文件数均为 0，部分条款另见根合集；这是归档/vendor 范围差异，不据此判定违规，也不能用未选中为由删除完整研究包的声明责任。

原文可识别的标识候选含 MIT、BSD-2-Clause、BSD-3-Clause、ISC、Apache-2.0、JSON、Unlicense；按实际文本和文件范围记录，不拼装整包 AND/OR 授权。版权、许可、免责、修改说明及条件性 NOTICE 要求分别保留，5 个 golang.org/x 模块的 PATENTS 单列，AUTHORS 不推断为独立法律义务。根 MIT 仍只适用于其范围，不能覆盖依赖。

- yaml 的 LICENSE 区分部分文件 MIT、其余 Apache-2.0，并含 Canonical NOTICE；具名声明中只找到 Apache boilerplate/链接，完整 Apache 条款尚未闭合，没有补取或替换。
- uniseg 有 7 处源文件引用 Unicode 许可页面，其中 6 处属于 Linux 选中输入；相应完整文本与版本未识别，不凭链接或包名猜测许可标识。
- jsmin 原 LICENSE 保留用途限制：`The Software shall be used for Good, not Evil.`。它未被该 Linux 构建选择，但仍在完整研究包中，不能把它描述为无条件许可或因未选中而忽略。

源码头扫描只覆盖相关本地文本文件前 100 行，未声称穷尽全部内容来源或归档外声明。最终文件集合、二进制、Go 编译器/运行时/标准库随附声明与平台打包内容仍未完成清点；本节没有法律结论、合规通过或可分发性承诺。

固定研究原输入共 1285 项，前后逐字节 SHA 一致；对应研究 manifest 的 before/after 均为 `2087eaa1d6bac8087d3baf45781f73cea1fdfac7fcf4553f709c16573975fa71`。扩大监测的 2593 项不能泛称全部一致：唯一变化是活动台账，主控已确认由主控按授权并行写入，许可盘点任务没有写它。完整源/vendor 1136 项及 Linux 选中 420 项与原审计清单均一致；这些完整性事实与许可适用性裁决分开。

### 可检查的完整明文引导方法

本节给出两次研究使用的固定引导方法和脱敏命令模板；最终运行使用重新封存的 `bootstrap-crlf-final`，实际结果另列。所有 `/<run>`、`/<verified-go-1.26.0>`、`<relative-path>`、`<literal-block>`、`<nonce>`、`<phase>` 均为占位符，必须由当次已审阅输入替换；模板不包含本机 UID、PID、工作区路径或完整源码。实际身份、工具绝对路径/摘要、逐块命令及原始日志仅留在忽略证据目录。

1. 普通用户先建立专属私有研究目录和空的 target/bin、local、returned 及各缓存目录；target/source 初始不存在，不预置候选二进制。parent 不把源码复制到目标，由自有 PTY 的非交互 `/bin/sh -s` 接收后续明文。子进程建立自己的 controlling TTY、关闭多余 FD、安装已验证的门禁后 exec Shell；门禁安装不在 parent 完成，不引入新端点或用户启动脚本。
2. 固定 serializer 按清单逐文件处理有效 UTF-8 原字节。路径与数据都使用 POSIX 单引号字面引用；遇单引号时依次闭合引用、以双引号包裹该单引号、再重新打开单引号。每段按引用后成本最多 640 B 切分，保留 UTF-8 字符边界；不添加尾 LF，不用 printf 的格式串解释数据，也不使用编码命令、反斜杠解码、eval、source 或文件协议隐藏执行。
3. 每个文件先由 `printf '%s' '' > <字面路径>` 建立空文件，再用 `printf '%s' <字面内容> >> <字面路径>` 逐段追加；父目录只由 `/bin/mkdir -p -- <字面路径>` 建立。CR/LF 作为原始字节留在引用参数内，不把 CR 转换为 LF，不用超长 here-doc 替代分块。
4. 每组明文命令附匹配的 ACK；含 ACK 不超过 8192 B，物理行含 LF 不超过 1024 B，单次 PTY 写入不超过 1024 B。等到同 Shell 的精确响应再发下一组，文件重建后逐项路径/字节/SHA 加直接字节比较全部匹配，才准进入构建。
5. prepare 与 execute 分离：先封存完整命令流、逐块字节数/摘要、源清单、差异、环境、工具与脚本 pin；execute 接受精确批准的预览 SHA，实发块必须逐块等于封存块且累计摘要匹配。普通文件协议载荷另存原件，不混入明文命令摘要。旧 harness/prepared 的集成 runtime 均未运行；首次 reviewed 的失败及其预览单独保留，不能替代最终重新封存的执行记录。

字面文件生成的模板如下；占位内容替换后须重新按上述固定 serializer 分组封存，不能直接将这个短示例当成完整输入。

```sh
/bin/mkdir -p -- 'target/source/<relative-directory>'
printf '%s' '' > 'target/source/<relative-path>'
printf '%s' '<literal-block>' >> 'target/source/<relative-path>'
```

同一个 Shell 先保存 TTY，再用可见明文关闭 ECHO 和 ICRNL；继续保持 canonical 输入。ICRNL 会改变原始 CR，因此其状态是部署前提，不能偷偷由 parent 修改。重建后、构建前以及最终收尾都需按保存值还原，退出 trap 作为补充；最终 RESULT 已确认完整 termios 相等，首次失败时未正常恢复的事实另行保留。

```sh
set -u
umask 077
set -C
saved_tty_state=$('/usr/bin/stty' '-g')
trap '"/usr/bin/stty" "$saved_tty_state"' 0
'/usr/bin/stty' '-echo'
'/usr/bin/stty' '-icrnl'
# 此处只发送已封存的源码生成块，并等待同 Shell ACK。
'/usr/bin/stty' "$saved_tty_state"
```

集成目标 Shell 使用完整白名单环境，不继承 HOME 或任意环境项。下表中的目录均属于同一 `/<run>`，第一次构建前为空；环境开关必须配合实际子树门禁与收尾证据，不能单独充当禁网证明。

```text
PATH=/usr/bin:/bin
LC_ALL=C.UTF-8
LANG=C.UTF-8
TERM=dumb
PS1=
PS2=
GOTOOLCHAIN=local
GOENV=off
GOWORK=off
GOPROXY=off
GOSUMDB=off
GOTELEMETRY=off
CGO_ENABLED=0
GOMAXPROCS=2
GOVCS=*:off
GOOS=linux
GOARCH=amd64
GOAMD64=v1
GOCACHE=/<run>/cache
GOMODCACHE=/<run>/modcache
GOPATH=/<run>/gopath
GOTMPDIR=/<run>/gotmp
TMPDIR=/<run>/tmp
```

两个绝对路径 Go 命令按顺序在同一受限子树执行；trz 从空缓存构建，tsz 复用该缓存，分别记录。它们输出本次新产物，不能运行前一分段编译出的未适配产物。

```sh
cd '/<run>/target/source' && '/<verified-go-1.26.0>/go/bin/go' build -mod=vendor -buildvcs=false -trimpath -p=2 -o '/<run>/target/bin/trz' ./cmd/trz
cd '/<run>/target/source' && '/<verified-go-1.26.0>/go/bin/go' build -mod=vendor -buildvcs=false -trimpath -p=2 -o '/<run>/target/bin/tsz' ./cmd/tsz
```

随后由 attach-only、固定文本 protocol=1 的研究 peer 配合两新产物，按以下顺序执行版本检查、上传接收、目标摘要和下载发送。peer 使用本次生成的 65536 B 文件，不取得新凭证或连接；每阶段仍需同 Shell 开始/结束与退出码证据。

```sh
'/<run>/target/bin/trz' --version
'/<run>/target/bin/tsz' --version
'/<run>/target/bin/trz' -q -B 4k -t 10 '/<run>/target'
/usr/bin/sha256sum -- '/<run>/target/pilot-transfer.bin'
'/<run>/target/bin/tsz' -q -B 4k -t 10 '/<run>/target/pilot-transfer.bin'
```

上述构建与检查命令均包在如下明文阶段标记中；`$$` 是当次 Shell 的运行期值，正文不保留其实际数值。控制器遇非零、缺标记、超时或不匹配就停止后续发送，不自动重试。

```sh
printf '\nPILOT_<nonce>_<phase>_BEGIN:%s\n' "$$"
# 当阶段唯一的已封存明文命令
pilot_rc=$?
printf '\nPILOT_<nonce>_<phase>_END:%s:%s\n' "$$" "$pilot_rc"
```

最终必须对本次本机源文件、目标真实文件、回传真实文件逐字节及 SHA-256 比较，不能只看版本字符串、旧 wire MD5 或 peer 退出 0。恢复原 termios 后退出同一 Shell，核对拥有的进程、进程组、FD 与父安全状态，保留失败和清理错误。完整自举整体 360 s、peer 120 s 等预算按已审方案固定；最终实际值、采样限制与清理状态见下文，不用独立分段的资源峰值填充。

### 完整 bootstrap：首次失败、最终结果与任务 1.2 结论

本节依据两次执行的 `EXECUTION-REPORT.md`、receipt、真实 RESULT、`BOOTSTRAP-INTEGRATED-ACCEPTANCE.json` 和 `BOOTSTRAP-SAMPLING-SCOPE.json` 记录实际结果。旧 harness/prepared 没有集成 runtime；`bootstrap-reviewed` 与 `bootstrap-crlf-final` 总计实际运行两次，分别保留首次失败与最终完成证据。

**首次失败保留。** `bootstrap-reviewed` 在 06:45 UTC 获授权，随后一次执行已重建 1136 项适配源、编译两个新产物并取得两条 1.2.2 版本证据，但上传只观察到 trigger，没有完成握手。PTY 输出在 port 0 后为 CR CR LF，读行仅去掉一个 CR，旧 trigger 正则不接受剩余 CR，等待下一行 15 s 后超时。runner 耗时 36.785755 s（约 36.786 s），没有发送 ACT 或协议数据；未进入目标 SHA、下载和三文件比较。实际输入只是历史预览的严格前缀，不能记成完整命令摘要一致。未发送协议的判断基于精确预览前缀，不以源码内容中出现 `#ACT` 的全文搜索假阳性代替。

首次结束时自有组消失、日志与 PTY FD 已关闭、父状态一致，cleanup_errors 为空；但目标 TTY 仍为 raw，完整 termios 不等于初态，**不能记为正常 TTY 恢复**。旧 RESULT、输入/输出、失败报告和保留的源、产物、缓存均未改写或删除。

**纠正与预算延续。** 前两批静态纠正及原件保留，包括 TTY 掩码局部变量遮蔽和组消失结果检查的修正；最后一批为累计第 3/3 批，仅给 peer 的 port 0 trigger 增加一个可选 CR，并为新运行重新封存 nonce、pins、预览和 seal。owner 字节不变，通用帧、超时、来源检查、Go、gate、源码与许可未改；内存中的旧实测行回归及错误形式拒绝记录保留。旧准备累计 11 分钟，加最后一批准备 226.734 s，不能以最终短运行抵销。harness 纠正 3/3 已到限、runtime 总计两次，不重置为首次，不增加第四批或再次运行。

**第二次实际结果。** `bootstrap-crlf-final` 使用新封存实例，在 07:05 UTC 完成总第 2 次 runtime；runner 为 **27.692222 s**，外层控制器为 27.835013 s，二者口径分开。记录条件是普通用户、Linux amd64/v1、`/bin/sh -s` 实际由 dash 执行、CGO=0；已有私有 Go 1.26.0、stty、mkdir、sha256sum、proc 及允许执行的私有目录是明确前提。这里只验证这些已声明开发前提下的 Linux 研究，没有通过 PTY 离线下发 Go 工具链，不推广为普通目标已具备这些条件。

| 第二次集成验证项   | 实际结果与边界                                                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 源码明文交付       | 同一新 PTY 重建 1136 文件 / 16,501,793 B，目标、冻结源及记录清单一致，逐文件真实字节直接比较一致；21 CR、无尾 LF 与原许可字节保持。                                    |
| 新 trz 构建        | 空缓存冷构建，退出 0，23.988793 s，7,009,023 B；SHA-256 `dbf48af36ec044ffcb4dcd623292649eade2c917d784be14aaeb9a493186af6f`。                                           |
| 新 tsz 构建        | 共享前次缓存，非冷构建，退出 0，0.387745 s，7,167,144 B；SHA-256 `95b565eb135d27fbea0f6c826ab17c3192ab37d645392d3a110cc597cca32f08`。                                  |
| 两版本与两方向运行 | 两新产物分别输出 go 1.2.2，上传、目标独立 `/usr/bin/sha256sum`、下载三个阶段均取得同 Shell 结束证据。                                                                  |
| 三个真实文件       | 本机源、目标、回传均为 65536 B，直接字节比较一致；三个 SHA-256 均为 `7daca2095d0438260fa849183dfc67faa459fdf4936e1bc91eec6b281b27e4c2`，目标独立摘要精确行唯一且匹配。 |
| 同 Shell 完成      | 两构建、两版本、上传、目标 SHA、下载、最终恢复共 8 个阶段各有匹配的 `END:0`；Shell 正常退出 0，不仅依赖 runner 退出码。                                                |
| TTY、父状态与回收  | 初始与关闭前完整 termios 相同；父安全状态一致，自有组消失，日志句柄与 master/slave FD 关闭，cleanup_errors 为空。                                                      |

两个新产物摘要与首次构建产物相等；这只证明两次摘要相等，不是完整二进制可重现性验证。源、vendor、go.mod/go.sum、许可与所有固定输入、脚本/pins 的后核未发现改变；旧失败目录继续冻结。最终运行保留源、产物、缓存和三个真实文件供复核，没有把这些研究文件的保留称为进程或 FD 残留，也未额外删除它们。

**命令与协议分账。** 最终完整明文为 **19,090,797 B**，SHA-256 `c2cf23ad8516a5a6bdbecd3622288c3fc90e83d7d93352e52e113459d0c72a31`；实发 2589 命令块加 seal 注释共 2590 项逐块精确匹配，重构字节与完整预览相同，累计明文摘要也一致。全部 PTY 输入为 **19,116,651 B = 19,090,797 B 明文 + 25,854 B 协议**；全部输入 SHA-256 为 `35fc0c709aec560de61ab60c2d51a2cf06f3e7b4fd436192b0505f2c0687e9d6`，不能与命令摘要混同。协议按批准命令块的精确边界分离，所有字节均有归属、无边界解析错误，不使用全文 `#ACT` 搜索。上传/下载各有一次 ACT，均为文本 protocol=1；真实协议写入另由三文件一致性支持，不只依据日志中存在标记。

**采样范围。** 本次 resources 的 91 个样本共 91 条进程记录，时间跨度 27.123299 s，全部只覆盖 Shell。直接观测为 Shell 在 gate 后 NoNewPrivs=1、Seccomp=2、无异常可见 socket FD；没有采到 Go、编译器或候选的完整后代资源，**没有取得这些子树的 RSS 或 CPU 峰值**。后代 seccomp 约束的依据是既有 gate 的 fork/exec 实测加继承语义，不能写成本次后代逐一采样；过滤器数量未暴露，继续未知。原独立离线构建的 RSS 也不能移作本次峰值。

**任务 1.2 范围结论。** 对照任务要求，实际记录了普通用户、Linux 架构、Shell 和基础工具条件，通过完整可检查的 PTY 明文提供源码与 vendor、在目标以空缓存及固定 vendor 离线构建、分别检查两方向工具，并以三个真实文件的直接字节比较与 SHA-256 验证往返。上述证据完成任务 1.2，连同原 1.1 为 **2/49**。已有私有 Go 1.26.0、stty/proc 及可执行位置是声明前提；本实验没有离线下发工具链，也没有将这些开发条件选定为面向用户的最低条件。生产组件、部署模板及三平台最低条件的锁定仍归任务 1.7。

1.3–1.8、6.*、9.3 等其余任务仍未完成；尤其 1.7/6.3 的目录移动反例和许可缺口未被本次往返消除。该 fixture 的同 Shell/nonce 绑定不是产品级实例及环境身份响应，未验证应用集成、完整文件安全、取消/失同步或压力预算。没有选定生产组件、部署模板或面向用户的最低条件，没有实际 macOS/Windows 目标证据；两平台范围不缩减，也不用当前 Linux 研究替代。

## 任务状态与未完成门槛

| 任务范围                                       | 当前状态                                                                                                                                                     |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1.1 固定候选源码研究                           | 已完成；固定来源、版本、根源码许可、摘要及 F01–F15 适配结论保留原研究范围。                                                                                  |
| 1.2 Linux 部署及双向检测                       | 已完成；在声明的普通用户、Linux/Shell/基础工具前提下，以完整明文提供源码、离线构建、双向运行及真实文件往返取得证据。首次失败与预算保留，历史四 case 不抵扣。 |
| 1.3 macOS、1.4 Windows                         | 需要各自独立部署、检查、往返和执行限制证据；未完成。                                                                                                         |
| 1.5 多跳/tmux/容器/WSL、1.6 失同步与取消       | 未完成；需接收器退出、SSH 回退、半帧、超时、迟到载荷及输出不可用证据。                                                                                       |
| 1.7 三平台安全文件层、1.8 压力与预算           | 未完成；附录的有限原语实验不覆盖完整目录约束、链接/reparse 竞态、并发压力、三平台名称及解压与状态预算。                                                      |
| 2–8 领域、协调、Sharing、安装、传输、快照与 UI | 本研究没有实施，不改变其任务状态。                                                                                                                           |
| 9 交付矩阵及工程门禁                           | 保持未完成；本次文档工程检查不替代三平台、E2E、真实 Electron、打包或完整功能矩阵验证。                                                                       |

生产组件、面向用户的完整部署模板、最低条件和预算仍待各自实际证据。Linux 的本次研究已记录实际部署及双向往返，但不替代三平台通用目标部署、产品传输、取消与失败路径验证；macOS/Windows 仍需各自真实目标证据，不以客户端可启动或将整个平台标为不可用代替。第三方源码、归档、脚本、二进制、环境日志和来源原件均不随本文提交。
