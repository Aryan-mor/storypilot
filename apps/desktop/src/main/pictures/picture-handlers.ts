import { ipcMain } from "electron";
import { readPicture } from "@packages/core/pictures/picture-files";
import type { PictureMaker } from "@packages/core/pictures/picture-maker";
import { attempt } from "@packages/core/problem";
import { storyFlowTarget } from "@packages/core/stories/flow-target";
import type { Database } from "@packages/db/database";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import {
  CLEAR_PICTURE_CHANNEL,
  OPEN_PICTURE_CHANNEL,
  PICTURE_STATE_CHANNEL,
  READ_PICTURE_CHANNEL,
  START_PICTURE_CHANNEL,
  STOP_PICTURE_CHANNEL,
} from "../../shared/picture-channels";
import {
  pictureInputSchema,
  type OpenPictureResult,
  type PictureState,
  type StartPictureResult,
} from "../../shared/pictures";
import { sendToWindows } from "../send-to-windows";

export const showPictureState = (state: PictureState): void => {
  sendToWindows(PICTURE_STATE_CHANNEL, state);
};

const start = (db: Database, maker: PictureMaker, input: unknown): Promise<StartPictureResult> =>
  attempt(() => {
    const { references, request, storyId } = pictureInputSchema.parse(input);
    const target = storyId && storyFlowTarget(db, storyId);
    return maker.start({ references, request, target });
  });

const open = (folder: string, name: unknown): Promise<OpenPictureResult> =>
  attempt(async () => ({
    file: await readPicture(folder, pictureNameSchema.parse(name)),
    ok: true,
  }));

interface PictureTools {
  db: Database;
  folder: string;
  pictures: PictureMaker;
}

export const registerPictureHandlers = ({ db, folder, pictures }: PictureTools): void => {
  ipcMain.handle(OPEN_PICTURE_CHANNEL, (_event, name: unknown) => open(folder, name));
  ipcMain.handle(CLEAR_PICTURE_CHANNEL, pictures.clear);
  ipcMain.handle(READ_PICTURE_CHANNEL, pictures.state);
  ipcMain.handle(START_PICTURE_CHANNEL, (_event, input: unknown) => start(db, pictures, input));
  ipcMain.handle(STOP_PICTURE_CHANNEL, pictures.stop);
};
