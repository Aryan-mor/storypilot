import { z } from "zod";
import type { Problem } from "@packages/core/problem";
import type { TakeJob } from "@packages/core/takes/take-maker";
import type { ShotTakeState, TakeEntry } from "@packages/core/takes/takes";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { LANGUAGES } from "@packages/db/episodes/languages";
import { shotIdSchema } from "@packages/db/scripts/script-id";
import { takeIdSchema } from "@packages/db/takes/take-id";

export type { TakeJob } from "@packages/core/takes/take-maker";
export type { ShotTakeState, ShotVersionState, TakeEntry } from "@packages/core/takes/takes";

export const readTakesInputSchema = z.object({
  episodeId: episodeIdSchema,
});
export type ReadTakesInput = z.input<typeof readTakesInputSchema>;

export const makeTakeInputSchema = z.object({
  episodeId: episodeIdSchema,
  language: z.enum(LANGUAGES).nullable().optional(),
  seed: z.number().int().positive().max(2_147_483_647).optional(),
  shotId: shotIdSchema,
});
export type MakeTakeInput = z.input<typeof makeTakeInputSchema>;

export const takeActionInputSchema = z.object({
  episodeId: episodeIdSchema,
  takeId: takeIdSchema,
});
export type TakeActionInput = z.input<typeof takeActionInputSchema>;

export const openTakeInputSchema = z.object({
  takeId: takeIdSchema,
});
export type OpenTakeInput = z.input<typeof openTakeInputSchema>;

export interface TakesState {
  job: TakeJob;
  shots: ShotTakeState[];
}

/** Making, previewing, approving and deleting shot videos. */
export interface TakesApi {
  approve: (input: TakeActionInput) => Promise<Problem | { ok: true; take: TakeEntry }>;
  delete: (input: TakeActionInput) => Promise<Problem | { ok: true }>;
  make: (input: MakeTakeInput) => Promise<Problem | { ok: true; seed: number }>;
  onState: (onChange: (job: TakeJob) => void) => () => void;
  open: (input: OpenTakeInput) => Promise<Problem | { ok: true; video: Uint8Array<ArrayBuffer> }>;
  read: (input: ReadTakesInput) => Promise<TakesState>;
  stop: () => Promise<void>;
}
