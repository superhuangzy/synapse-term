/** 事务已写入或已结算时，订阅者故障不能改变调用结果。 */
export function notifySessionListeners<T>(
  listeners: ReadonlySet<(event: T) => void>,
  event: T,
): void {
  for (const listener of listeners) {
    try {
      listener(event);
    } catch (error) {
      console.error('[session] Session 监听器抛出异常', error);
    }
  }
}
