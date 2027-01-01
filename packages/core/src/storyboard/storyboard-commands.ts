import { z } from "zod";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { defineCommand } from "../define-command";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { readStoryboard } from "./storyboard";

export const STORYBOARD_COMMANDS = {
  "storyboard.get": defineCommand({
    description:
      "Read the pictures of an episode: one for each place and each shot of its script, and in scenes the main picture of each scene that has two or more positions (scripts_setScenePositions), which shows everybody in place. source is the place a scene or shot is drawn in, or the place that a changed place is drawn from. waitingFor says why one cannot be drawn or approved yet. drawWaitingFor says why a shot cannot be drawn although the picture that it has can still be approved: the main picture of its scene must be drawn and approved first. Places come from the library, so their picture is the newest one there. isReady means that the user approved what the episode uses, isOutdated that a changed place shows an older picture of the place before, and newPicture is a newer picture of a place that the user can take over in the app. A picture without approvedAt still waits for the user. people are its characters: isReady means that shots can be drawn with them, and newPicture is a newer sheet that the user can take over in the app. They are drawn and approved in the app, or with storyboard_draw and storyboard_approvePictures.",
    effect: "read",
    input: z.object({ episodeId: episodeIdSchema }),
    run: ({ db }, { episodeId }) => {
      mustFindEpisode(db, episodeId);
      return readStoryboard(db, episodeId);
    },
  }),
};
