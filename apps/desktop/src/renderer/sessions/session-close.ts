import { errorMessageZh } from '../i18n/zh-cn.js';

export interface SessionCloseFailure {
  sessionId: string;
  reason: unknown;
}

export interface SessionCloseSettlement {
  /** 成功关闭或 Main 不再持有（例如启动失败后已移除）的会话都计入。 */
  closedIds: string[];
  /** 被拒绝的关闭请求需要在界面保留并提示用户重试。 */
  failures: SessionCloseFailure[];
}

/**
 * 批量关闭的逐项结算：每个会话独立得到结果，单项失败不影响其余会话。
 * 返回 false 表示 Main 不再持有该会话（例如启动失败后已移除），按幂等关闭成功处理。
 * 只有 reject 才保留为失败，提示用户重试。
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
    if (result.status === 'fulfilled') {
      closedIds.push(sessionId);
      return;
    }
    failures.push({
      sessionId,
      reason: result.reason,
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
