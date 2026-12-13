import type { McpRuntimeStatus } from '../../preload/preload-api.js';

export type ViewMode = 'workspace' | 'settings';

export interface RenameState {
  sessionId: string;
  value: string;
}

export interface ContextMenuState {
  sessionId: string;
  x: number;
  y: number;
}

export interface ShareDialogState {
  sessionId: string;
  terminalType: string;
  title: string;
  mcpStatus: McpRuntimeStatus;
}

export type CloseRangeDirection = 'left' | 'right';

export interface CloseRangeState {
  sessionId: string;
  direction: CloseRangeDirection;
}
