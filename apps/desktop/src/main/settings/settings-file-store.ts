import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

/** 把一个 JSON 设置文件规整为内存值；无法接受的内容应抛错。 */
export interface SettingsFileDefinition<T> {
  readonly path: string;
  readonly read: (value: unknown) => T;
  readonly defaults: () => T;
  readonly write: (value: T) => unknown;
}

export interface SettingsFileStore<T> {
  readonly path: string;
  load(): Promise<T>;
  save(value: T): Promise<void>;
}

/**
 * 进程内串行、原子替换的 JSON 设置文件。
 *
 * `save()` 沿 promise 链排队，链尾始终恢复为 resolved，因此一次失败不会阻塞后续保存，
 * 而本次调用方仍会收到自己的拒绝。写入先落到带进程 ID 的临时文件，再 rename 覆盖目标，
 * 避免并发保存交错或留下半写文件。
 */
export function createSettingsFileStore<T>(
  definition: SettingsFileDefinition<T>,
): SettingsFileStore<T> {
  let writeQueue: Promise<void> = Promise.resolve();
  return {
    path: definition.path,
    async load() {
      try {
        return definition.read(JSON.parse(await readFile(definition.path, 'utf8')) as unknown);
      } catch (error) {
        if (isNotFoundError(error)) return definition.defaults();
        await preserveCorruptFile(definition.path);
        return definition.defaults();
      }
    },
    save(value) {
      const task = async (): Promise<void> => {
        await mkdir(dirname(definition.path), { recursive: true });
        const temporaryPath = `${definition.path}.${process.pid}.tmp`;
        await writeFile(
          temporaryPath,
          `${JSON.stringify(definition.write(value), null, 2)}\n`,
          'utf8',
        );
        await rename(temporaryPath, definition.path);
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

function isNotFoundError(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === 'object' &&
    'code' in error &&
    (error as { code?: unknown }).code === 'ENOENT'
  );
}

async function preserveCorruptFile(path: string): Promise<void> {
  const timestamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-');
  try {
    await rename(path, `${path}.corrupt-${timestamp}`);
  } catch (error) {
    console.error('[settings] 无法保留损坏的设置文件', path, error);
  }
}
