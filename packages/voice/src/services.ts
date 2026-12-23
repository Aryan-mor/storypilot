/** `custom` is any other service with an OpenAI-style speech address, local ones included. */
export const VOICE_SERVICES = ["google", "vertex", "openrouter", "openai", "custom"] as const;
export type VoiceService = (typeof VOICE_SERVICES)[number];
