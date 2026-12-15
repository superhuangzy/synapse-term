import type { EmbeddedMcpServerOptions, McpController } from '@synapse-term/mcp-runtime';
import type { DesktopLifecycle } from './desktop-lifecycle.js';

export function desktopMcpEndpointOptions(
  controller: Pick<McpController, 'getSettingsSnapshot' | 'callTool' | 'releaseCaller'>,
  lifecycle: DesktopLifecycle,
): EmbeddedMcpServerOptions {
  return {
    getSettings: () => controller.getSettingsSnapshot(),
    callTool: (name, input, _authorizedToken, callerId, signal) => {
      if (lifecycle.closing) throw new Error('SESSION_EXPIRED: 应用正在退出');
      return controller.callTool(name, input, callerId, signal);
    },
    onCallerClosed: (callerId) => {
      void controller.releaseCaller(callerId);
    },
  };
}
