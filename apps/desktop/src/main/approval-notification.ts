const NOTIFICATION_TITLE = 'Synapse Term 需要人工审批';
const NOTIFICATION_PROMPT = '外部客户端请求执行高危命令，请在 60 秒内裁决。';
const UNKNOWN_RISK = '未知';

/** 与 `CommandRisk` 对齐的白名单；不接受 payload 中任意字符串充当风险级别。 */
const KNOWN_RISKS = new Set(['read_only', 'mutating', 'privileged', 'destructive', 'unknown']);

const MAX_SESSION_ID_LENGTH = 128;
const MAX_SESSION_ALIAS_LENGTH = 80;

export interface ApprovalNotificationContent {
  title: string;
  body: string;
}

/**
 * 由 Main 侧白名单字段构造审批通知。
 *
 * 系统通知可能出现在锁屏与通知中心，因此只允许包含审批提示、目标 Session 的可读别名与
 * `sessionId`、以及风险级别；命令原文、前缀、参数和凭据一律不进入通知正文。
 * 审批卡片仍通过完整 payload 展示命令。
 */
export function buildApprovalNotification(payload: unknown): ApprovalNotificationContent {
  const record = isRecord(payload) ? payload : {};
  const sessionAlias = sanitizeText(record.sessionAlias, MAX_SESSION_ALIAS_LENGTH);
  const sessionId = sanitizeText(record.sessionId, MAX_SESSION_ID_LENGTH);
  const risk =
    typeof record.risk === 'string' && KNOWN_RISKS.has(record.risk) ? record.risk : UNKNOWN_RISK;
  const session = formatSession(sessionAlias, sessionId);
  return {
    title: NOTIFICATION_TITLE,
    body: [
      NOTIFICATION_PROMPT,
      ...(session === undefined ? [] : [`会话：${session}。`]),
      `风险级别：${risk}。`,
    ].join(''),
  };
}

function formatSession(
  sessionAlias: string | undefined,
  sessionId: string | undefined,
): string | undefined {
  if (sessionAlias !== undefined && sessionId !== undefined) {
    return `${sessionAlias}（${sessionId}）`;
  }
  return sessionAlias ?? sessionId;
}

function sanitizeText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  let sanitized = '';
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;
    sanitized += isUnsafeCodePoint(codePoint) ? ' ' : character;
  }
  const normalized = sanitized.replace(/\s+/g, ' ').trim();
  return normalized.length === 0 ? undefined : normalized.slice(0, maxLength);
}

function isUnsafeCodePoint(codePoint: number): boolean {
  return codePoint <= 0x1f || codePoint === 0x7f || (codePoint >= 0x80 && codePoint <= 0x9f);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
