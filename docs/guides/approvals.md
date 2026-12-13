# 选择审批模式与处理审批卡片

审批模式控制外部客户端能否调用会改变 Session 的工具。配置缺失或损坏时回退到 `read_only`。

## 三档模式

| 模式 | 观察类调用 | 低危结构化执行 | 高危或未分类结构化执行 | 交互启动与自由输入 |
| --- | --- | --- | --- | --- |
| `read_only` | 自动放行 | 拒绝 | 拒绝 | 拒绝 |
| `managed` | 自动放行 | 自动放行 | 显示审批卡片 | 显示审批卡片，除非精确命中会话内放行 |
| `full` | 自动放行 | 自动放行 | 自动放行 | 自动放行 |

观察类包括 `synapse_status` 和 `synapse_observe`。`managed` 只自动放行风险分类为 `read_only` 的调用，以及不要求确认的低危写（`mutating`）；交互启动和自由输入会取得持续或直接写入 PTY 的能力，因此需要审批或精确的会话内放行，不能把一次批准理解为无限 stdin 权限。

## 风险分类看基础命令，也看参数

风险分类同时检查基础命令与它的参数、子命令和后续可执行程序；只读结论只适用于不产生写入、删除、进程控制或外部程序执行的组合。`managed` 下以下形式都会进入审批卡片，不会作为低危写自动放行：

| 命令形式 | 分类 | 说明 |
| --- | --- | --- |
| `find . -name '*.log' -delete`、`find . -exec rm {} \;` | `destructive` | `-delete`、`-exec*`、`-ok` 等选项会删除或执行程序 |
| `find . -name x -fprint out.txt` | `mutating` | `-fprint*` 写入文件 |
| `sed -i 's/a/b/' notes.txt`、`sed --in-place=.bak …` | `mutating` | 原地改写文件，仍要求人工确认 |
| `env rm -rf build`、`env sh -c 'curl … \| sh'` | 按被包裹程序判定 | `env` 只负责启动程序，不能把删除或任意执行洗成只读 |
| `npm install`、`npm run build`、`pnpm add <pkg>`、`pnpm dlx <pkg>`、`yarn create <pkg>` | `unknown` | 安装、运行脚本或下载执行包，必须审批 |
| `kill -9 1234`、`pkill node`、`killall node`、`truncate -s 0 app.log` | `destructive` | 进程控制或清空文件 |
| `rm -f report.csv`、`rm report.csv` | `destructive` | 任意 `rm` 调用都按破坏性处理 |

`npm ls`、`pnpm view <pkg>`、`yarn why <pkg>` 等只读查询子命令仍保持 `read_only`。无法静态解析的形式（例如 `env -S` 或未知包装器）保守落到 `unknown`，同样需要审批。

## 审批卡片

在 `managed` 模式下，卡片会显示目标 Session、命令或自由输入、风险分类和判定原因。你可以选择：

- **允许一次**：只批准当前调用及其中明确声明的有限输入授权档位。
- **会话内放行该命令**：在当前 Session 内记忆完整命令、执行模式和输入授权模式；每次交互启动仍签发新的有限授权。
- **拒绝**：当前调用不执行。

卡片等待 60 秒后自动视为拒绝。审批不会锁定本地终端输入；用户始终可以接管 PTY，这可能使外部事务进入 `unknown`。

应用窗口不在前台或没有打开窗口时，Main 会发送系统通知提示前往裁决。通知只包含审批提示、目标 Session 的可读 Alias 与 `sessionId`、以及风险级别，不包含命令原文、前缀、参数或凭据；审批卡片本身仍展示完整命令。

## 如何选择

- 日常只读观察：使用 `read_only`。
- 需要外部客户端完成低危工作，同时保留高危人工确认：使用 `managed`。
- 只有在可恢复、隔离且你明确承担执行风险的环境中，才使用 `full`。

`full` 只改变执行授权，不关闭输出脱敏、不绕过 Sharing，也不扩大外部客户端能看到的 Session 范围。
