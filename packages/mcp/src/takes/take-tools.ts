import { z } from "zod";
import { readTakeFrames, type TakeFrame } from "@packages/core/takes/take-frames";
import { approveShotTake, deleteShotTake, listTakes } from "@packages/core/takes/takes";
import { writeMovements } from "@packages/core/takes/write-movements";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { languageSchema } from "@packages/db/episodes/languages";
import { shotIdSchema } from "@packages/db/scripts/script-id";
import { findTake } from "@packages/db/takes/query";
import { takeIdSchema } from "@packages/db/takes/take-id";
import { defineTool } from "../define-tool";
import { APPROVE, CHANGE, DISCARD, READ, SPEND, STOP } from "../hints";
import { SPENDS } from "../notes";
import { started } from "../tool-result";

export const TAKE_TOOLS = [
  defineTool({
    annotations: SPEND,
    description: `Have the app's AI write the small movement of every shot that has none, and say who is seen speaking there. The script must be approved first. What the user decided about a speaker stays. To write them yourself instead, read the topic shotVideos and use scripts_setShotMovement and scripts_setShotSpeaker. Returns at once. Watch it with writing_status. ${SPENDS}`,
    input: z.object({ episodeId: episodeIdSchema }),
    name: "takes_writeMovements",
    run: (app, { episodeId }) => started(writeMovements(app, episodeId), "writing_status"),
  }),
  defineTool({
    annotations: READ,
    description:
      "Read the shot videos (takes) of an episode: job is the take currently being made (of any episode), and shots lists every shot with its kind (shared, onCamera or picture), movement, speaker, versions, prompts, waitingFor reasons, saved takes, and approvedTake. warning is set when more than one person speaks in a shot (a video moves the lips of one person, the one with the most lines until somebody chooses): cut it with scripts_splitShotBySpeaker (topic dialogueCoverage).",
    input: z.object({ episodeId: episodeIdSchema }),
    name: "takes_status",
    run: ({ db, takes }, { episodeId }) => ({
      job: takes.state(),
      shots: listTakes(db, episodeId),
    }),
  }),
  defineTool({
    annotations: CHANGE,
    description:
      "Start making one short video (take) for a shot on this computer. Omit language for shared shots; give the spoken language for on-camera shots. Omit seed for a fresh unused seed (retry with a new seed). Returns at once; watch takes_status. Costs nothing and runs offline through WanGP.",
    input: z.object({
      episodeId: episodeIdSchema,
      language: languageSchema.nullable().optional(),
      seed: z.number().int().positive().max(2_147_483_647).optional(),
      shotId: shotIdSchema,
    }),
    name: "takes_make",
    run: ({ takes }, input) => started(takes.make(input), "takes_status"),
  }),
  defineTool({
    annotations: STOP,
    description: "Stop making the current shot video, also one that the user started.",
    input: z.object({}),
    name: "takes_stop",
    run: ({ takes }) => {
      takes.stop();
    },
  }),
  defineTool({
    annotations: APPROVE,
    description:
      "Approve a saved take for its shot (replacing any earlier approval for the same version). Use only when the user asked you to approve. A shared shot is approved once for all languages; an on-camera shot is approved once per spoken language.",
    input: z.object({
      episodeId: episodeIdSchema,
      takeId: takeIdSchema,
    }),
    name: "takes_approve",
    run: ({ db }, { episodeId, takeId }) => approveShotTake(db, episodeId, takeId),
  }),
  defineTool({
    annotations: DISCARD,
    description: "Delete a saved take and remove its video file from disk.",
    input: z.object({
      episodeId: episodeIdSchema,
      takeId: takeIdSchema,
    }),
    name: "takes_delete",
    run: async ({ db, takes }, { episodeId, takeId }) => {
      await deleteShotTake(db, takes.takesFolder(), episodeId, takeId);
    },
  }),
  defineTool({
    annotations: READ,
    content: (frames: TakeFrame[]) => [
      {
        text: frames.map(({ label, seconds }) => `${label} (${seconds.toFixed(2)}s)`).join(", "),
        type: "text",
      },
      ...frames.map(({ bytes, mediaType }) => ({
        data: Buffer.from(bytes).toString("base64"),
        mimeType: mediaType,
        type: "image" as const,
      })),
    ],
    description:
      "Extract start, middle, and end frames from a saved take so you can check identity, framing, movement, and whether the person turned around before approving it.",
    input: z.object({ takeId: takeIdSchema }),
    name: "takes_view",
    run: async ({ db, takes }, { takeId }) => {
      const take = findTake(db, takeId);
      if (!take) {
        throw new Error("This take no longer exists");
      }
      const file = await takes.find(takeId);
      if (!file) {
        throw new Error("The file of this take is missing");
      }
      return readTakeFrames(file, take.frames);
    },
  }),
];
