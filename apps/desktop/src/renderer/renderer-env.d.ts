import type { DesktopApi } from '../preload/preload-api.js';

declare global {
  interface Window {
    synapseTerm?: DesktopApi;
    __synapseMockMcpApproval?: (command?: string) => string;
    __synapseMockMcpTimeout?: () => boolean;
    __synapseMockMcpFinish?: () => void;
    __synapseMockTerminalOutput?: (sessionId: string, data: string) => void;
    __synapseMockTerminalResize?: (sessionId: string, cols: number, rows: number) => void;
    __synapseMockTerminalWrite?: (sessionId: string, data: string) => void;
  }
}

export {};
