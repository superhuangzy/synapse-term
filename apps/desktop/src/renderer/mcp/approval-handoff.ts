import type { McpApprovalRequest } from '../../preload/preload-api.js';

/**
 * 审批卡片的交接只清除被裁决或关闭的那一项。
 *
 * Main 可能在裁决回复到达 Renderer 之前已推送下一条审批；无条件清空会丢掉新卡片，
 * 用户只能等待 60 秒超时。按请求 ID 条件更新保证队列中的每一项至少展示一次。
 */
export function clearApprovalIfCurrent(
  current: McpApprovalRequest | undefined,
  requestId: string,
): McpApprovalRequest | undefined {
  return current?.id === requestId ? undefined : current;
}
