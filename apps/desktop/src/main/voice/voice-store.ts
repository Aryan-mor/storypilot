import { voiceSettingsSchema } from "@packages/voice/settings";
import { createEncryptedStore } from "../encrypted-store";

export const voiceStore = createEncryptedStore("voice-settings.bin", voiceSettingsSchema);
