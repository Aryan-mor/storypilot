import { z } from "zod";
import type { Problem } from "@packages/core/problem";
import { MAX_SAMPLE_LENGTH } from "./voice-limits";

export const sampleTextSchema = z.string().trim().min(1).max(MAX_SAMPLE_LENGTH);

export type SampleResult =
  Problem | { audio: Uint8Array<ArrayBuffer>; mediaType: string; ok: true };

export interface VoiceApi {
  speakSample: (text: string) => Promise<SampleResult>;
}
