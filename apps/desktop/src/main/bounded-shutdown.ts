export const SHUTDOWN_TIMEOUT_MS = 5_000;

export interface BoundedShutdownTask {
  name: string;
  run: () => Promise<unknown>;
}

export interface BoundedShutdownFailure {
  name: string;
  reason: unknown;
}

export interface BoundedShutdownReport {
  /** 所有任务都在时限内结算，无论成功还是失败。 */
  completed: boolean;
  failures: BoundedShutdownFailure[];
  /** 超时时仍未结算的任务名。 */
  unfinished: string[];
}

/**
 * 有界退出清理：启动全部任务并在固定上限内等待。
 * 单个任务拒绝不会阻止其余任务结算；超时后立即返回未完成项，由调用方强制退出。
 */
export async function runBoundedShutdown(
  tasks: readonly BoundedShutdownTask[],
  timeoutMs: number,
): Promise<BoundedShutdownReport> {
  const settled = new Set<string>();
  const failures: BoundedShutdownFailure[] = [];
  const all = Promise.allSettled(
    tasks.map(async ({ name, run }) => {
      try {
        await run();
      } catch (error) {
        failures.push({ name, reason: error });
        throw error;
      } finally {
        settled.add(name);
      }
    }),
  );

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), timeoutMs);
  });

  try {
    const outcome = await Promise.race([all.then(() => 'settled' as const), timeout]);
    if (outcome === 'settled') {
      return { completed: true, failures, unfinished: [] };
    }
    return {
      completed: false,
      failures,
      unfinished: tasks.filter((task) => !settled.has(task.name)).map((task) => task.name),
    };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
