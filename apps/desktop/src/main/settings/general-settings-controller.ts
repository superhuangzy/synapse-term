import {
  createGeneralSettingsStore,
  sanitizeGeneralSettings,
  type GeneralSettings,
} from './general-settings.js';

export interface GeneralSettingsControllerOptions {
  settingsStoreDirectory: string;
  apply: (settings: GeneralSettings) => Promise<void>;
}

export class GeneralSettingsController {
  readonly #store: ReturnType<typeof createGeneralSettingsStore>;
  readonly #apply: (settings: GeneralSettings) => Promise<void>;
  #settings: GeneralSettings = sanitizeGeneralSettings(undefined);
  #updates: Promise<void> = Promise.resolve();

  constructor(options: GeneralSettingsControllerOptions) {
    this.#store = createGeneralSettingsStore(options.settingsStoreDirectory);
    this.#apply = options.apply;
  }

  async reload(): Promise<GeneralSettings> {
    this.#settings = await this.#store.load();
    await this.#apply(this.#settings);
    return structuredClone(this.#settings);
  }

  async getSettings(): Promise<GeneralSettings> {
    return structuredClone(this.#settings);
  }

  updateSettings(patch: Partial<GeneralSettings>): Promise<GeneralSettings> {
    const changes = structuredClone(patch);
    // 等前一次保存和应用结算后再合并，失败的候选不能带入下一次更新。
    const update = this.#updates.then(async () => {
      const next = sanitizeGeneralSettings({ ...this.#settings, ...changes });
      await this.#store.save(next);
      this.#settings = next;
      await this.#apply(next);
      return structuredClone(next);
    });
    this.#updates = update.then(
      () => undefined,
      () => undefined,
    );
    return update;
  }
}
