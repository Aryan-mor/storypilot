import type { ServiceStore } from "@packages/services/settings";
import type { VoiceSettings } from "@packages/voice/settings";
import { EMPTY_STORE, fromVoiceSettings } from "./service-settings";

interface Stores {
  current: {
    backUp: () => Promise<void>;
    exists: () => Promise<boolean>;
    read: () => Promise<ServiceStore | undefined>;
    write: (store: ServiceStore) => Promise<void>;
  };
  /** Where the voice was saved before there were services. */
  old: {
    read: () => Promise<undefined | VoiceSettings>;
    remove: () => Promise<void>;
  };
}

/** The old file is removed only when its voice is safe in the new one. */
export const loadServices = async (
  { current, old }: Stores,
  newId: string,
): Promise<ServiceStore> => {
  if (await current.exists()) {
    const saved = await current.read();
    if (!saved) {
      // The file stays too, because it can be readable again at the next start, such as when a keyring
      // was locked. A copy that fails must not stop the start.
      await current.backUp().catch(() => undefined);
    }
    return saved ?? EMPTY_STORE;
  }
  const voice = await old.read();
  if (!voice) {
    return EMPTY_STORE;
  }
  const moved = fromVoiceSettings(voice, newId);
  try {
    await current.write(moved);
    await old.remove();
  } catch {
    // The old file stays, so nothing is lost and the app still starts.
  }
  return moved;
};
