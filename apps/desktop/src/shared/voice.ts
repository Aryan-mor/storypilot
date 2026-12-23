import { z } from "zod";
import type { Problem } from "@packages/core/problem";
import { VOICE_SERVICES } from "@packages/voice/services";
import { MAX_SAMPLE_LENGTH } from "./voice-limits";

export const sampleTextSchema = z.string().trim().min(1).max(MAX_SAMPLE_LENGTH);

/** The voice settings as the UI may see them: without the key. */
export const voiceDetailsSchema = z.object({
  baseUrl: z.string(),
  modelId: z.string(),
  service: z.enum(VOICE_SERVICES),
  voice: z.string(),
});
export type VoiceDetails = z.infer<typeof voiceDetailsSchema>;

/** What the form sends. An empty `secret` keeps the saved key. */
export const voiceInputSchema = voiceDetailsSchema.extend({ secret: z.string() });
export type VoiceInput = z.infer<typeof voiceInputSchema>;

export type SaveVoiceResult = Problem | { ok: true };
export type SampleResult =
  Problem | { audio: Uint8Array<ArrayBuffer>; mediaType: string; ok: true };

export interface VoiceApi {
  read: () => Promise<undefined | VoiceDetails>;
  remove: () => Promise<void>;
  save: (input: VoiceInput) => Promise<SaveVoiceResult>;
  speakSample: (text: string) => Promise<SampleResult>;
}
