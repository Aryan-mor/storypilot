import { ipcMain } from "electron";
import type { PictureMaker } from "@packages/core/pictures/picture-maker";
import { toProblem } from "@packages/core/problem";
import { storyFlowTarget } from "@packages/core/stories/flow-target";
import type { Database } from "@packages/db/database";
import {
  CLEAR_PICTURE_CHANNEL,
  PICTURE_STATE_CHANNEL,
  READ_PICTURE_CHANNEL,
  START_PICTURE_CHANNEL,
  STOP_PICTURE_CHANNEL,
} from "../../shared/picture-channels";
import {
  pictureInputSchema,
  type PictureState,
  type StartPictureResult,
} from "../../shared/pictures";
import { sendToWindows } from "../send-to-windows";

export const showPictureState = (state: PictureState): void => {
  sendToWindows(PICTURE_STATE_CHANNEL, state);
};

const start = (db: Database, maker: PictureMaker, input: unknown): StartPictureResult => {
  try {
    const { references, request, storyId } = pictureInputSchema.parse(input);
    return maker.start(request, references, storyId && storyFlowTarget(db, storyId));
  } catch (error) {
    return toProblem(error);
  }
};

export const registerPictureHandlers = (db: Database, maker: PictureMaker): void => {
  ipcMain.handle(CLEAR_PICTURE_CHANNEL, maker.clear);
  ipcMain.handle(READ_PICTURE_CHANNEL, maker.state);
  ipcMain.handle(START_PICTURE_CHANNEL, (_event, input: unknown) => start(db, maker, input));
  ipcMain.handle(STOP_PICTURE_CHANNEL, maker.stop);
};
