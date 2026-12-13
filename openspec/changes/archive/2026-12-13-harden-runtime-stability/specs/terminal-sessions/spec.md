## ADDED Requirements

### Requirement: Output Consumer Isolation

Session 输出与 PTY 退出事件的分发 MUST 隔离每个消费者：单个监听器抛错 MUST NOT 成为未处理拒绝、终止 Main 进程、阻塞后续输出分发或阻止 `pty_exit` 送达。分发实现 MUST 为异步入队任务附加拒绝处理；监听器异常 MUST 被记录，其他监听器 MUST 继续收到同一事件。

#### Scenario: A throwing output listener does not stop others

- **WHEN** 一个 Session 输出事件有多个监听器，其中一个抛出异常
- **THEN** 其他监听器 MUST 仍收到该事件，Session MUST 保持运行，Main 进程 MUST NOT 因未处理拒绝退出

#### Scenario: PTY exit survives a listener failure

- **WHEN** 输出监听器在处理前一批数据时抛错，随后 PTY 退出
- **THEN** `pty_exit` MUST 仍被分发，Session 状态 MUST 按退出码更新，等待退出的调用方 MUST 被唤醒

#### Scenario: Enqueue rejection is contained

- **WHEN** 输出或退出入队任务内部抛错导致 promise 拒绝
- **THEN** 该拒绝 MUST 被捕获并记录，后续入队任务 MUST 继续按顺序执行
