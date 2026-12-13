import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type McpApprovalMode = 'read_only' | 'managed' | 'full';

export const DEFAULT_MCP_PORT = 4_739;

export function normalizeMcpApprovalMode(value: unknown): McpApprovalMode {
  return value === 'managed' || value === 'full' ? value : 'read_only';
}

export interface McpSettings {
  enabled: boolean;
  approvalMode: McpApprovalMode;
  token?: string | undefined;
  port: number;
}

export interface McpSettingsStore {
  load(): Promise<McpSettings>;
  save(settings: McpSettings): Promise<void>;
  readonly path: string;
}

const DEFAULT_SETTINGS: McpSettings = Object.freeze({
  enabled: false,
  approvalMode: 'read_only',
  port: DEFAULT_MCP_PORT,
});

export function generateMcpToken(): string {
  return randomBytes(32).toString('base64url');
}

export function sanitizeMcpSettings(value: unknown): McpSettings {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return structuredClone(DEFAULT_SETTINGS);
  }
  const record = value as Record<string, unknown>;
  if (
    record.approvalMode !== 'read_only' &&
    record.approvalMode !== 'managed' &&
    record.approvalMode !== 'full'
  ) {
    return structuredClone(DEFAULT_SETTINGS);
  }
  const token =
    typeof record.token === 'string' && record.token.length > 0 ? record.token : undefined;
  const port =
    typeof record.port === 'number' &&
    Number.isInteger(record.port) &&
    record.port >= 1 &&
    record.port <= 65_535
      ? record.port
      : DEFAULT_MCP_PORT;
  return {
    enabled: record.enabled === true,
    approvalMode: normalizeMcpApprovalMode(record.approvalMode),
    ...(token === undefined ? {} : { token }),
    port,
  };
}

/** 磁盘上的设置必须是带有效审批模式的对象；否则视为损坏，先保留备份再回退默认值。 */
function parsePersistedMcpSettings(value: unknown): McpSettings {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('MCP 设置文件内容不是对象');
  }
  const approvalMode = (value as Record<string, unknown>).approvalMode;
  if (approvalMode !== 'read_only' && approvalMode !== 'managed' && approvalMode !== 'full') {
    throw new Error('MCP 设置文件的审批模式无效');
  }
  return sanitizeMcpSettings(value);
}

export function createMcpSettingsStore(directory: string): McpSettingsStore {
  const path = join(directory, 'settings.json');
  let writeQueue: Promise<void> = Promise.resolve();
  return {
    path,
    async load() {
      try {
        return parsePersistedMcpSettings(JSON.parse(await readFile(path, 'utf8')) as unknown);
      } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
          return structuredClone(DEFAULT_SETTINGS);
        }
        await preserveCorruptFile(path);
        return structuredClone(DEFAULT_SETTINGS);
      }
    },
    save(settings) {
      const task = async (): Promise<void> => {
        await mkdir(directory, { recursive: true });
        const temporaryPath = `${path}.${process.pid}.tmp`;
        await writeFile(temporaryPath, `${JSON.stringify(settings, null, 2)}\n`, 'utf8');
        await rename(temporaryPath, path);
      };
      const result = writeQueue.then(task, task);
      writeQueue = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    },
  };
}

async function preserveCorruptFile(path: string): Promise<void> {
  const timestamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-');
  try {
    await rename(path, `${path}.corrupt-${timestamp}`);
  } catch (error) {
    console.error('[mcp-settings] 无法保留损坏的设置文件', path, error);
  }
}
