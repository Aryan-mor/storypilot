import type { TabgateSettings, TabgateStore } from "./tabgate-store";

export interface CachedTabgateStore extends TabgateStore {
  /** The connection as last read or saved, for a job that must know it at once. */
  current: () => TabgateSettings | undefined;
}

export const cacheTabgateStore = async (store: TabgateStore): Promise<CachedTabgateStore> => {
  let saved = await store.read();
  return {
    current: () => saved,
    read: async () => {
      saved = await store.read();
      return saved;
    },
    remove: async () => {
      await store.remove();
      saved = undefined;
    },
    write: async (settings) => {
      await store.write(settings);
      saved = settings;
    },
  };
};
