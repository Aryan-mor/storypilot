import { z } from "zod";
import { storyIdSchema } from "@packages/db/stories/story-id";
import { defineCommand } from "../define-command";
import { mustFindStory } from "../stories/must-find-story";
import { readStoryboard } from "./storyboard";

export const STORYBOARD_COMMANDS = {
  "storyboard.get": defineCommand({
    description:
      "Read the pictures of a story: one for each place and each shot of its script. source is the place a shot is drawn in, or the place that a changed place is drawn from. waitingFor says why one cannot be drawn yet. A picture without approvedAt still waits for the user. The user has them drawn and approves them in the app.",
    effect: "read",
    input: z.object({ storyId: storyIdSchema }),
    run: ({ db }, { storyId }) => {
      mustFindStory(db, storyId);
      return readStoryboard(db, storyId);
    },
  }),
};
