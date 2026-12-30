import { ipcMain } from "electron";
import { chooseCoverBackground } from "@packages/core/episode-covers/cover-pictures";
import type { PictureMaker } from "@packages/core/pictures/picture-maker";
import { attempt, type Problem } from "@packages/core/problem";
import type { Database } from "@packages/db/database";
import {
  UPLOAD_COVER_BACKGROUND_CHANNEL,
  uploadCoverBackgroundInputSchema,
} from "../../shared/episode-covers";

interface CoverTools {
  db: Database;
  fonts: string;
  folder: string;
  pictures: PictureMaker;
}

const uploadBackground = (tools: CoverTools, input: unknown): Promise<Problem | { ok: true }> =>
  attempt(async () => {
    const { bytes, episodeId, language } = uploadCoverBackgroundInputSchema.parse(input);
    return chooseCoverBackground(tools, episodeId, language, bytes);
  });

export const registerEpisodeCoverHandlers = (tools: CoverTools): void => {
  ipcMain.handle(UPLOAD_COVER_BACKGROUND_CHANNEL, (_event, input: unknown) =>
    uploadBackground(tools, input),
  );
};
