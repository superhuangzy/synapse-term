import { join } from 'node:path';

import { createSettingsFileStore } from '../settings/settings-file-store.js';

export function updatePreferences(directory: string) {
  return createSettingsFileStore<boolean>({
    path: join(directory, 'updates.json'),
    defaults: () => true,
    read: (value) => {
      if (
        value !== null &&
        typeof value === 'object' &&
        'automaticChecks' in value &&
        typeof value.automaticChecks === 'boolean'
      ) {
        return value.automaticChecks;
      }
      throw new Error('更新偏好缺少 automaticChecks 布尔值');
    },
    write: (enabled) => ({ automaticChecks: enabled }),
  });
}
