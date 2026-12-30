import { randomUUID } from "node:crypto";
import type { Database } from "@packages/db/database";
import {
  failCover,
  saveCoverBackground,
  saveGeneratedBackground,
  startCoverGeneration,
} from "@packages/db/episode-covers/query";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import type { PictureFile } from "@packages/protocol/files";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { readPicture, savePicture } from "../pictures/picture-files";
import type { PictureMaker } from "../pictures/picture-maker";
import { onlyProblem, toProblem, type Problem } from "../problem";
import { storyFlowTarget } from "../stories/flow-target";
import { coverPrompt, coverReferences } from "./cover-prompt";
import { renderCoverIfPossible } from "./cover-render";

interface CoverPictureTools {
  db: Database;
  folder: string;
}

/** Takes the user's own picture as the background of a cover, which is then rendered with its text. */
export const chooseCoverBackground = async (
  tools: CoverPictureTools & { fonts: string },
  episodeId: EpisodeId,
  language: Language,
  file: PictureFile,
): Promise<{ ok: true }> => {
  const { db, folder } = tools;
  mustFindEpisode(db, episodeId);
  const picture = await savePicture(folder, randomUUID(), file);
  saveCoverBackground(db, episodeId, language, { picture, source: "upload" });
  await renderCoverIfPossible(tools, episodeId, language);
  return { ok: true };
};

/** Asks the chosen picture service for a new background. Its result is saved when it arrives. */
export const startCoverBackground = async (
  tools: CoverPictureTools & { fonts: string; pictures: PictureMaker },
  episodeId: EpisodeId,
  language: Language,
): Promise<Problem | { ok: true }> => {
  const { db, folder, pictures } = tools;
  const episode = mustFindEpisode(db, episodeId);
  const references = await Promise.all(
    coverReferences(db, episodeId).map((picture) => readPicture(folder, picture)),
  );
  const prompt = coverPrompt(db, episodeId);
  startCoverGeneration(db, episodeId, language, prompt);
  try {
    const started = pictures.start({
      onSaved: (picture) => {
        mustFindEpisode(db, episodeId);
        saveGeneratedBackground(db, episodeId, language, picture);
        void renderCoverIfPossible(tools, episodeId, language);
      },
      references,
      request: { prompt, shape: "9:16", size: "2k" },
      target: storyFlowTarget(db, episode.storyId),
    });
    if (!started.ok) {
      failCover(db, episodeId, language, started.problem);
      return onlyProblem(started);
    }
    return { ok: true };
  } catch (error) {
    const problem = toProblem(error);
    failCover(db, episodeId, language, problem.problem);
    return problem;
  }
};
