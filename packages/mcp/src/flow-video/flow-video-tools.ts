import { z } from "zod";
import {
  FLOW_CLIP_SECONDS,
  MAX_FLOW_PROMPT,
  MAX_FLOW_SCENES,
  type FlowSceneInput,
} from "@packages/core/flow-video/scenes";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { flowSceneIdSchema } from "@packages/db/flow-scenes/flow-ids";
import { shotIdSchema } from "@packages/db/scripts/script-id";
import { defineTool } from "../define-tool";
import { CHANGE, READ, SPEND, STOP } from "../hints";
import { chosenPictureFields, readChosenPicture } from "../pictures/chosen-picture";

const MAX_TRIM_SECONDS = 600;

const frameSchema = z.object(chosenPictureFields);
type Frame = z.output<typeof frameSchema>;

const sceneSchema = z.object({
  endFrame: frameSchema.nullable().optional().describe("null takes the end frame away"),
  id: flowSceneIdSchema.optional().describe("From scenes_list. Left out for a new scene"),
  prompt: z.string().trim().min(1).max(MAX_FLOW_PROMPT).optional(),
  seconds: z
    .number()
    .min(0.5)
    .max(FLOW_CLIP_SECONDS)
    .optional()
    .describe("The planned length. Flow always makes 8 seconds"),
  shotIds: z
    .array(shotIdSchema)
    .min(1)
    .optional()
    .describe("The shots of the script that this scene covers, following each other"),
  startFrame: frameSchema
    .optional()
    .describe("Left out on a new scene, the approved picture of its first shot"),
  trimEndSeconds: z.number().min(0.5).max(MAX_TRIM_SECONDS).nullable().optional(),
  trimStartSeconds: z.number().min(0).max(MAX_TRIM_SECONDS).optional(),
});

const toInput = async (
  folder: string,
  { endFrame, startFrame, ...scene }: z.output<typeof sceneSchema>,
): Promise<FlowSceneInput> => {
  const read = (frame: Frame) => readChosenPicture(folder, frame);
  return {
    ...scene,
    endFrame: endFrame ? await read(endFrame) : endFrame,
    startFrame: startFrame ? await read(startFrame) : undefined,
  };
};

const ofEpisode = z.object({ episodeId: episodeIdSchema });

export const FLOW_VIDEO_TOOLS = [
  defineTool({
    annotations: READ,
    description:
      "Read the scenes of an episode that Google Flow makes as video clips: for each its prompt, frames, covered shots, trim, the status of its clip, the error of Flow if it failed, and videoFile. Read the topic flowVideos first.",
    input: ofEpisode,
    name: "scenes_list",
    run: ({ flowVideos }, { episodeId }) => flowVideos.read(episodeId),
  }),
  defineTool({
    annotations: CHANGE,
    description:
      "Set all scenes of an episode, in order. Give the id of a scene that exists to keep it and its clip; what you leave out of it stays. A scene whose id you leave out of the list is removed. Making no video, this costs nothing.",
    input: z.object({
      episodeId: episodeIdSchema,
      scenes: z.array(sceneSchema).max(MAX_FLOW_SCENES),
    }),
    name: "scenes_set",
    run: async ({ flowVideos, folder }, { episodeId, scenes }) => {
      const inputs: FlowSceneInput[] = [];
      for (const scene of scenes) {
        inputs.push(await toInput(folder, scene));
      }
      return flowVideos.save(episodeId, inputs);
    },
  }),
  defineTool({
    annotations: CHANGE,
    description:
      "Use an mp4 on this computer as the clip of a scene, for example one that was made in Flow by hand. The file is copied. Nothing is sent to Flow.",
    input: z.object({
      file: z.string().describe("The full path of an mp4 on this computer"),
      sceneId: flowSceneIdSchema,
    }),
    name: "scenes_attachVideo",
    run: async ({ flowVideos }, { file, sceneId }) => {
      await flowVideos.attach(sceneId, file);
    },
  }),
  defineTool({
    annotations: SPEND,
    description:
      "Have Google Flow make the video clips of scenes through tabgate, one after another. EVERY CLIP COSTS CREDITS of the user: call it only when the user asked for it, with allowCredits true. A scene that has a clip, or whose last request may already have been paid for, is skipped unless remake is true. Returns at once; watch flowVideo_status. Nothing is sent a second time by itself.",
    input: z.object({
      allowCredits: z.literal(true).describe("That the user allowed to spend credits"),
      episodeId: episodeIdSchema,
      remake: z
        .boolean()
        .optional()
        .describe("Pay for a new clip also where there is one. Only when the user asked for it"),
      sceneIds: z.array(flowSceneIdSchema).min(1).optional().describe("Left out, all scenes"),
    }),
    name: "flowVideo_make",
    run: ({ flowVideos }, request) => flowVideos.make(request),
  }),
  defineTool({
    annotations: READ,
    description:
      "Read the queue of Flow videos and the status of every scene of an episode. queue.state paused means that it waits for the user: queue.problem says why, such as no credits, a warning of Google or tabgate not running. After that is solved, flowVideo_make goes on.",
    input: ofEpisode,
    name: "flowVideo_status",
    run: ({ flowVideos }, { episodeId }) => {
      const { queue, scenes } = flowVideos.read(episodeId);
      return {
        queue,
        scenes: scenes.map(({ id, maybeSent, number, problem, status, videoFile }) => ({
          id,
          maybeSent,
          number,
          problem,
          status,
          videoFile,
        })),
      };
    },
  }),
  defineTool({
    annotations: STOP,
    description:
      "Stop the queue of Flow videos, also one that the user started. What waits is removed and what Flow did not get is cancelled. stillMaking true means that Flow already got one, which cannot be taken back and is still collected.",
    input: z.object({}),
    name: "flowVideo_stop",
    run: ({ flowVideos }) => flowVideos.stop(),
  }),
];
