import type { SessionSummary } from '../preload/preload-api.js';

export function isInteractiveSession(session: SessionSummary): boolean {
  return session.pty === 'starting' || session.pty === 'running';
}

export function adjacentSession(
  sessions: readonly SessionSummary[],
  activeSession: SessionSummary | undefined,
  delta: 1 | -1,
): SessionSummary | undefined {
  const currentIndex = sessions.findIndex((session) => session.id === activeSession?.id);
  if (currentIndex < 0) return delta === 1 ? sessions[0] : sessions.at(-1);
  if (sessions.length === 1) return undefined;
  return sessions[(currentIndex + delta + sessions.length) % sessions.length];
}

export function chooseInitialSessionId(
  sessions: readonly SessionSummary[],
  preferredId = '',
): string {
  const preferred = sessions.find(
    (session) => session.id === preferredId && isInteractiveSession(session),
  );
  return preferred?.id ?? sessions.find(isInteractiveSession)?.id ?? sessions[0]?.id ?? '';
}
