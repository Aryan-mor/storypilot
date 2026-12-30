import { z } from "zod";
import { writeMovements } from "@packages/core/takes/write-movements";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { defineTool } from "../define-tool";
import { SPEND } from "../hints";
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
];
