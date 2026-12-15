export const UPDATE_CHECK_COOLDOWN_MS = 30_000;
export const RELEASES_URL = 'https://github.com/superhuangzy/synapse-term/releases';

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'verifying'
  | 'ready'
  | 'installing'
  | 'error'
  | 'unsupported';

export interface UpdateCandidate {
  id: string;
  version: string;
  releaseNotes: string;
}

export interface UpdateState {
  phase: UpdatePhase;
  currentVersion: string;
  automaticChecks: boolean;
  lastCheckedAt: string | null;
  /** 按上次检查发起时间算出的可重试时刻（Unix 毫秒），尚未检查时为 null。 */
  nextCheckAt: number | null;
  candidate: UpdateCandidate | null;
  progress: number | null;
  error: { stage: 'check' | 'download' | 'verify' | 'prepare' | 'install'; message: string } | null;
  unsupportedReason: string | null;
}

export interface InstallationImpact {
  candidateId: string;
  version: string;
  sessionCount: number;
  confirmationId: string;
}

export interface UpdateApi {
  getState(): Promise<UpdateState>;
  setAutomaticChecks(enabled: boolean): Promise<UpdateState>;
  check(): Promise<UpdateState>;
  download(candidateId: string): Promise<UpdateState>;
  cancel(): Promise<UpdateState>;
  getInstallImpact(candidateId: string): Promise<InstallationImpact>;
  install(candidateId: string, confirmationId: string): Promise<UpdateState>;
  onChanged(listener: (state: UpdateState) => void): () => void;
}
