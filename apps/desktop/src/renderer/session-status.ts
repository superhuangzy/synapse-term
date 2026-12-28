import type { SessionSummary } from '../preload/preload-api.js';

export type SessionAvailabilityTone = 'error' | 'muted' | 'ready' | 'busy';

export interface SessionAvailability {
  tone: SessionAvailabilityTone;
  label: string;
}

export function getSessionAvailability({
  pty,
  exitCode,
}: Pick<SessionSummary, 'pty' | 'exitCode'>): SessionAvailability {
  if (pty === 'failed') {
    return {
      tone: 'error',
      label: exitCode ? `终端已退出，退出码 ${exitCode}` : '终端已结束',
    };
  }
  if (pty === 'exited' || pty === 'interrupted') {
    return { tone: 'muted', label: pty === 'exited' ? '终端已退出' : '终端已中断' };
  }
  return pty === 'running'
    ? { tone: 'ready', label: '终端运行中' }
    : { tone: 'busy', label: '终端正在准备' };
}
