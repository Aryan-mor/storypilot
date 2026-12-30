import { z } from "zod";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { languageSchema } from "@packages/db/episodes/languages";
import { defineTool } from "../define-tool";
import { CHANGE, READ, STOP } from "../hints";
import { started } from "../tool-result";

const videoInput = z.object({
  episodeId: episodeIdSchema,
  language: languageSchema.optional().describe("Left out, the source language"),
});

export const VIDEO_TOOLS = [
  defineTool({
    annotations: CHANGE,
    description:
      "Make the video of an episode from its approved pictures and recordings. video_status says what is still missing. It is made on this computer and costs nothing. Returns at once. Watch it with video_status.",
    input: videoInput,
    name: "video_make",
    run: ({ video }, { episodeId, language }) =>
      started(video.make(episodeId, language), "video_status"),
  }),
  defineTool({
    annotations: READ,
    description:
      "Read the state of the video of an episode. job is the video that is being made, of any episode. missing says what is needed before it can be made. video is the one that was made: its key, and isCurrent, which is false when something changed since.",
    input: videoInput,
    name: "video_status",
    run: ({ video }, { episodeId, language }) => video.read(episodeId, language),
  }),
  defineTool({
    annotations: STOP,
    description: "Stop making the video, also one that the user started.",
    input: z.object({}),
    name: "video_stop",
    run: ({ video }) => {
      video.stop();
    },
  }),
];
