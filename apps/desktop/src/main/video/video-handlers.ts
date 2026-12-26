import { ipcMain, shell } from "electron";
import { readFile } from "node:fs/promises";
import { attempt } from "@packages/core/problem";
import type { VideoMaker } from "@packages/core/video/video-maker";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import type { VideoJob } from "../../shared/video";
import {
  MAKE_VIDEO_CHANNEL,
  OPEN_VIDEO_CHANNEL,
  READ_VIDEO_CHANNEL,
  SHOW_VIDEO_CHANNEL,
  STOP_VIDEO_CHANNEL,
  VIDEO_STATE_CHANNEL,
} from "../../shared/video-channels";
import { sendToWindows } from "../send-to-windows";

export const showVideoState = (job: VideoJob): void => {
  sendToWindows(VIDEO_STATE_CHANNEL, job);
};

const mustFindFile = async (maker: VideoMaker, input: unknown): Promise<string> => {
  const file = await maker.find(episodeIdSchema.parse(input));
  if (!file) {
    throw new Error("There is no video of this episode yet");
  }
  return file.path;
};

export const registerVideoHandlers = (maker: VideoMaker): void => {
  ipcMain.handle(MAKE_VIDEO_CHANNEL, (_event, input: unknown) =>
    attempt(() => maker.make(episodeIdSchema.parse(input))),
  );
  ipcMain.handle(OPEN_VIDEO_CHANNEL, (_event, input: unknown) =>
    attempt(async () => ({
      ok: true,
      video: new Uint8Array(await readFile(await mustFindFile(maker, input))),
    })),
  );
  ipcMain.handle(SHOW_VIDEO_CHANNEL, (_event, input: unknown) =>
    attempt(async () => {
      shell.showItemInFolder(await mustFindFile(maker, input));
      return { ok: true };
    }),
  );
  ipcMain.handle(READ_VIDEO_CHANNEL, (_event, input: unknown) =>
    maker.read(episodeIdSchema.parse(input)),
  );
  ipcMain.handle(STOP_VIDEO_CHANNEL, maker.stop);
};
