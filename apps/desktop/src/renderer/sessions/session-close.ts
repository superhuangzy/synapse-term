import { errorMessageZh } from '../i18n/zh-cn.js';

export interface SessionCloseFailure {
  sessionId: string;
  reason: unknown;
}

export interface SessionCloseSettlement {
  /** 只有 `sessions.close` 明确返回 true 的会话才计入。 */
  closedIds: string[];
  /** 拒绝或未确认关闭的会话，调用方必须保留它们。 */
  failures: SessionCloseFailure[];
}

const CLOSE_UNCONFIRMED = '会话关闭未被确认';

/**
 * 批量关闭的逐项结算：每个会话独立得到结果，单项失败不影响其余会话。
 * 返回 false 表示关闭请求没有生效，与 reject 一样按失败处理。
 */
export async function settleSessionClosures(
  sessionIds: readonly string[],
  close: (sessionId: string) => Promise<boolean>,
): Promise<SessionCloseSettlement> {
  const results = await Promise.allSettled(sessionIds.map((sessionId) => close(sessionId)));
  const closedIds: string[] = [];
  const failures: SessionCloseFailure[] = [];
  results.forEach((result, index) => {
    const sessionId = sessionIds[index];
    if (sessionId === undefined) return;
    if (result.status === 'fulfilled' && result.value === true) {
      closedIds.push(sessionId);
      return;
    }
    failures.push({
      sessionId,
      reason: result.status === 'rejected' ? result.reason : new Error(CLOSE_UNCONFIRMED),
    });
  });
  return { closedIds, failures };
}

export function closeFailureMessageZh(
  failures: readonly SessionCloseFailure[],
  titleOf: (sessionId: string) => string | undefined,
): string {
  const first = failures[0];
  if (first === undefined) return '';
  const titles = failures.map((failure) => titleOf(failure.sessionId) ?? failure.sessionId);
  const reason = errorMessageZh(first.reason);
  if (failures.length === 1) {
    return `会话“${titles[0]}”未能关闭，已保留在列表中：${reason}`;
  }
  return `${failures.length} 个会话未能关闭，已保留在列表中：${titles.join('、')}（首个错误：${reason}）`;
}
