import type { SessionSummary } from '../preload/preload-api.js';

const defaultAliasPattern = /^终端\s+(\d+)$/;
export const MIN_ID_FRAGMENT_LENGTH = 4;

type SessionIdentity = Pick<SessionSummary, 'id' | 'title'>;

export function getSessionLabel(
  session: SessionIdentity,
  sessions: readonly SessionIdentity[],
): { name: string; suffix: string } {
  const peers = sessions.filter((item) => item.title === session.title && item.id !== session.id);
  if (peers.length === 0) return { name: session.title, suffix: '' };

  let length = MIN_ID_FRAGMENT_LENGTH;
  while (
    length < session.id.length &&
    peers.some((item) => item.id.endsWith(session.id.slice(-length)))
  ) {
    length += 1;
  }
  const suffix = session.id.slice(-length);
  return { name: `${session.title}（ID 后缀 ${suffix}）`, suffix };
}

export function getDefaultSessionAlias(sessions: readonly Pick<SessionSummary, 'title'>[]): string {
  const usedNumbers = new Set<number>();
  for (const session of sessions) {
    const match = defaultAliasPattern.exec(session.title.trim());
    if (match === null) continue;
    const number = Number(match[1]);
    if (Number.isSafeInteger(number) && number > 0) usedNumbers.add(number);
  }
  let next = 1;
  while (usedNumbers.has(next)) next += 1;
  return `终端 ${next}`;
}

export function resolveSessionAlias(
  title: string,
  sessions: readonly Pick<SessionSummary, 'title'>[],
): string {
  const normalized = title.trim();
  return normalized.length > 0 ? normalized : getDefaultSessionAlias(sessions);
}
