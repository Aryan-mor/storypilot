import { z } from "zod";
import { MAX_VOICE_LENGTH } from "@packages/core/characters/character-limits";
import type { Problem } from "@packages/core/problem";
import { RECORD_MODES, type RecorderState } from "@packages/core/voice/recorder";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { LANGUAGES } from "@packages/db/episodes/languages";
import { recordingIdSchema } from "@packages/db/recordings/recording-file";
import { MAX_SAMPLE_LENGTH } from "./voice-limits";

export type { RecorderState } from "@packages/core/voice/recorder";

export const sampleInputSchema = z.object({
  text: z.string().trim().min(1).max(MAX_SAMPLE_LENGTH),
  /** Without it, the voice that is chosen for the app speaks. */
  voice: z.string().trim().min(1).max(MAX_VOICE_LENGTH).optional(),
});
export type SampleInput = z.input<typeof sampleInputSchema>;

export type SampleResult =
  Problem | { audio: Uint8Array<ArrayBuffer>; mediaType: string; ok: true };

export const recordInputSchema = z.object({
  episodeId: episodeIdSchema,
  /** Records this part. Without it, everything that is missing and ready is recorded. */
  key: z.string().optional(),
  language: z.enum(LANGUAGES).optional(),
  mode: z.enum(RECORD_MODES).optional(),
});
export type RecordInput = z.input<typeof recordInputSchema>;

export const recordingApprovalSchema = z.object({
  episodeId: episodeIdSchema,
  /** The recordings that the user listened to. */
  language: z.enum(LANGUAGES).optional(),
  recordings: z.array(z.object({ key: z.string(), recordingId: recordingIdSchema })).min(1),
});
export type RecordingApproval = z.input<typeof recordingApprovalSchema>;

/** What only the user can do. Reading the parts of an episode is a command. */
export interface VoiceApi {
  approve: (input: RecordingApproval) => Promise<Problem | { ok: true }>;
  /** Returns a function that stops listening. */
  onState: (onChange: (state: RecorderState) => void) => () => void;
  /** Reads one file of a recording. */
  open: (name: string) => Promise<Problem | { audio: Uint8Array<ArrayBuffer>; ok: true }>;
  read: () => Promise<RecorderState>;
  record: (input: RecordInput) => Promise<Problem | { ok: true }>;
  speakSample: (input: SampleInput) => Promise<SampleResult>;
  stop: () => Promise<void>;
}
