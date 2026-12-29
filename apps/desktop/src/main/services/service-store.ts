import { randomUUID } from "node:crypto";
import { serviceStoreSchema, type ServiceStore } from "@packages/services/settings";
import { voiceSettingsSchema } from "@packages/voice/settings";
import { createEncryptedStore } from "../encrypted-store";
import { loadServices } from "./load-services";
import { createSavedState, type SavedState } from "./saved-state";

export type ServiceState = SavedState<ServiceStore>;

/** Reads the saved services, once at start. */
export const openServiceState = async (): Promise<ServiceState> => {
  const store = createEncryptedStore("services.bin", serviceStoreSchema);
  const current = { ...store, backUp: () => store.backUp("services.unreadable.bin") };
  const old = createEncryptedStore("voice-settings.bin", voiceSettingsSchema);
  const initial = await loadServices({ current, old }, randomUUID());
  return createSavedState(initial, current.write);
};
