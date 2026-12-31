// ConPTY 在首段输出前关闭时，node-pty 可能在进程退出后再等 1 秒才通知。
export const DEFAULT_TERMINATION_WAIT_MS = process.platform === 'win32' ? 2_000 : 1_000;

// POSIX 的兜底信号由 Node 定时器发送，应用退出前需为它和后续退出通知留出时间。
export const POSIX_FORCE_KILL_DELAY_MS = 2_000;
export const SHUTDOWN_GRACE_MS = process.platform === 'win32' ? 0 : POSIX_FORCE_KILL_DELAY_MS;
