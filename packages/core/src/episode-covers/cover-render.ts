import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Database } from "@packages/db/database";
import { failCover, findEpisodeCover, saveRenderedCover } from "@packages/db/episode-covers/query";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { renderCoverImage } from "@packages/render/cover";
import { toProblem } from "../problem";
import { resolveCoverTexts } from "./cover-texts";

interface RenderTools {
  db: Database;
  fonts: string;
  folder: string;
}

/**
 * Renders the finished cover again from the saved background and texts. Does nothing without a
 * background yet. Never throws: a failure is saved on the cover row instead.
 */
export const renderCoverIfPossible = async (
  { db, folder, fonts }: RenderTools,
  episodeId: EpisodeId,
  language: Language,
): Promise<void> => {
  const row = findEpisodeCover(db, episodeId, language);
  if (!row?.backgroundPicture) {
    return;
  }
  const texts = resolveCoverTexts(db, episodeId, language, row);
  const workDir = await mkdtemp(path.join(tmpdir(), "storypilot-cover-"));
  try {
    const name = pictureNameSchema.parse(`${randomUUID()}.png`);
    await renderCoverImage(path.join(folder, row.backgroundPicture), texts, {
      fontsDir: fonts,
      language,
      output: path.join(folder, name),
      workDir,
    });
    saveRenderedCover(db, episodeId, language, name);
  } catch (error) {
    failCover(db, episodeId, language, toProblem(error).problem);
  } finally {
    await rm(workDir, { force: true, recursive: true });
  }
};
