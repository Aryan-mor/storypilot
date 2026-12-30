import { z } from "zod";
import { AFTER_ACTIONS, queueOptionsSchema } from "@packages/core/render-queue/render-queue";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { languageSchema } from "@packages/db/episodes/languages";
import { shotIdSchema } from "@packages/db/scripts/script-id";
import { defineTool } from "../define-tool";
import { APPROVE, CHANGE, DISCARD, READ, STOP } from "../hints";
import { started } from "../tool-result";

export const RENDER_QUEUE_TOOLS = [
  defineTool({
    annotations: CHANGE,
    description:
      "Add an episode (or a single shot) with its languages to the local video render queue.",
    input: z.object({
      episodeId: episodeIdSchema,
      languages: z.array(languageSchema).optional(),
      shotId: shotIdSchema.optional(),
    }),
    name: "renderQueue_add",
    run: ({ renderQueue }, input) => renderQueue.add(input),
  }),
  defineTool({
    annotations: DISCARD,
    description: "Remove an entry from the local video render queue.",
    input: z.object({ id: z.string().min(1) }),
    name: "renderQueue_remove",
    run: ({ renderQueue }, { id }) => renderQueue.remove(id),
  }),
  defineTool({
    annotations: CHANGE,
    description: "Move an entry to a new 0-based position in the local video render queue.",
    input: z.object({ id: z.string().min(1), toIndex: z.number().int().nonnegative() }),
    name: "renderQueue_move",
    run: ({ renderQueue }, { id, toIndex }) => renderQueue.move(id, toIndex),
  }),
  defineTool({
    annotations: READ,
    description:
      "Read the render queue state: entries, current shot, temperature, cooling status, options, and saved run summaries.",
    input: z.object({}),
    name: "renderQueue_status",
    run: ({ renderQueue }) => renderQueue.status(),
  }),
  defineTool({
    annotations: APPROVE,
    description:
      "Start running the render queue. autoApprove and afterAction (sleep/hibernate/shutdown) are destructive: use them only when the user explicitly asked. screensOffEnabled defaults to false; when true it covers all screens with a black fullscreen window while running (dismissed by any key, Esc, or mouse move; reopens after idleMinutes, default 3; closes when done/stopped; never turns displays off or uses SC_MONITORPOWER).",
    input: z.object({
      afterAction: z.enum(AFTER_ACTIONS).optional(),
      autoApprove: z.boolean().optional(),
      screensOffEnabled: z.boolean().optional(),
    }),
    name: "renderQueue_start",
    run: ({ renderQueue }, input) => started(renderQueue.start(input), "renderQueue_status"),
  }),
  defineTool({
    annotations: STOP,
    description: "Stop the running render queue. Never runs the after-queue power action.",
    input: z.object({}),
    name: "renderQueue_stop",
    run: ({ renderQueue }) => {
      renderQueue.stop();
    },
  }),
  defineTool({
    annotations: APPROVE,
    description:
      "Change or cancel the after-queue action (nothing, sleep, hibernate, shutdown), even while a run is active. Use sleep/hibernate/shutdown only when the user asked.",
    input: z.object({ afterAction: z.enum(AFTER_ACTIONS) }),
    name: "renderQueue_setAfter",
    run: ({ renderQueue }, { afterAction }) => renderQueue.setAfter(afterAction),
  }),
  defineTool({
    annotations: CHANGE,
    description:
      "Update render queue options: time budget, max tries, GPU cooling thresholds (default 83 -> 70 C), idle minutes (default 3), autoApprove, afterAction, and opt-in screensOffEnabled (disabled by default; covers screens with a black fullscreen window while running, never turns displays off).",
    input: queueOptionsSchema.partial(),
    name: "renderQueue_setOptions",
    run: ({ renderQueue }, input) => renderQueue.setOptions(input),
  }),
  defineTool({
    annotations: READ,
    description:
      "Read the summary of the most recent render queue run (index 0) or an earlier one.",
    input: z.object({ index: z.number().int().nonnegative().optional() }),
    name: "renderQueue_summary",
    run: ({ renderQueue }, { index }) => renderQueue.summary(index),
  }),
];
