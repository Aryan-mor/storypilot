import { z } from "zod";
import type {
  FlowMakeResult,
  FlowStopResult,
  FlowVideoState,
} from "@packages/core/flow-video/flow-queue";
import type { Problem } from "@packages/core/problem";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { flowSceneIdSchema } from "@packages/db/flow-scenes/flow-ids";
import { shotIdSchema } from "@packages/db/scripts/script-id";

export type { FlowMakeResult, FlowStopResult, FlowVideoState };

export const flowEpisodeSchema = z.object({ episodeId: episodeIdSchema });

export const saveFlowScenesSchema = z.object({
  episodeId: episodeIdSchema,
  scenes: z.array(
    z.object({
      id: flowSceneIdSchema.optional(),
      prompt: z.string().optional(),
      shotIds: z.array(shotIdSchema).optional(),
      trimEndSeconds: z.number().min(0.5).nullable().optional(),
      trimStartSeconds: z.number().min(0).optional(),
    }),
  ),
});
export type SaveFlowScenesInput = z.input<typeof saveFlowScenesSchema>;

export const makeFlowVideosSchema = z.object({
  allowCredits: z.literal(true),
  episodeId: episodeIdSchema,
  remake: z.boolean().optional(),
  sceneIds: z.array(flowSceneIdSchema).optional(),
});
export type MakeFlowVideosInput = z.input<typeof makeFlowVideosSchema>;

export const flowSceneInputSchema = z.object({
  episodeId: episodeIdSchema,
  sceneId: flowSceneIdSchema,
});
export type FlowSceneRef = z.input<typeof flowSceneInputSchema>;

export const chooseFlowFrameSchema = flowSceneInputSchema.extend({
  frame: z.enum(["end", "start"]),
  /** Takes the end frame away instead of choosing a file. */
  remove: z.boolean().optional(),
});
export type ChooseFlowFrameInput = z.input<typeof chooseFlowFrameSchema>;

export type FlowVideoResult = Problem | { ok: true; state: FlowVideoState };

/** The scenes of an episode and their Flow videos. Files are chosen in the system's own dialog. */
export interface FlowVideosApi {
  attach: (input: FlowSceneRef) => Promise<FlowVideoResult>;
  chooseFrame: (input: ChooseFlowFrameInput) => Promise<FlowVideoResult>;
  /** Costs credits of Flow. */
  make: (input: MakeFlowVideosInput) => Promise<FlowMakeResult | Problem>;
  /** Returns a function that stops listening. */
  onChange: (onChange: () => void) => () => void;
  read: (input: { episodeId: string }) => Promise<FlowVideoState>;
  save: (input: SaveFlowScenesInput) => Promise<FlowVideoResult>;
  show: (input: FlowSceneRef) => Promise<Problem | { ok: true }>;
  stop: () => Promise<FlowStopResult>;
}
