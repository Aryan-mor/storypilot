import { z } from "zod";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { defineCommand } from "../define-command";
import { listVoiceParts } from "./voice-parts";

export const VOICE_COMMANDS = {
  "voice.get": defineCommand({
    description:
      "Read the spoken parts of an episode in order: the lines of its script that are recorded together, and last the part where the narrator reads the vote card. Each comes with the voice of each speaker. A line without a name is the narrator, who has the voice that the user chose for the app. waitingFor says why a part cannot be recorded yet. A recording without approvedAt still waits for the user. The user has the parts recorded and approves them in the app.",
    effect: "read",
    input: z.object({ episodeId: episodeIdSchema }),
    run: ({ db }, { episodeId }) => listVoiceParts(db, episodeId),
  }),
};
