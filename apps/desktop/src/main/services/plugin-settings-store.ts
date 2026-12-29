import { createEncryptedStore } from "../encrypted-store";
import { pluginSettingsSchema, type PluginSettings } from "./plugin-settings";
import { createSavedState, type SavedState } from "./saved-state";

export type PluginSettingsState = SavedState<PluginSettings>;

/** Reads what the plugins saved, once at start. */
export const openPluginSettings = async (): Promise<PluginSettingsState> => {
  const store = createEncryptedStore("plugin-settings.bin", pluginSettingsSchema);
  const saved = await store.read();
  if (!saved && (await store.exists())) {
    // It can be readable again later, and the next save would destroy it.
    await store.backUp("plugin-settings.unreadable.bin").catch(() => undefined);
  }
  return createSavedState(saved ?? {}, store.write);
};
