import type { DesktopApi } from '../preload/preload-api.js';

declare global {
  interface Window {
    synapseTerm?: DesktopApi;
    __synapseMockMcpApproval?: (command?: string) => string;
    __synapseMockMcpTimeout?: () => boolean;
    __synapseMockMcpFinish?: () => void;
    __synapseMockTerminalOutput?: (sessionId: string, data: string) => void;
    __synapseMockTerminalResize?: (sessionId: string, cols: number, rows: number) => void;
    /** 同步记录可直接返回 Array.push 的长度，返回 Promise 可模拟延迟应答。 */
    __synapseMockTerminalWrite?: (sessionId: string, data: string) => void | number | Promise<void>;
  }
}

export {};
