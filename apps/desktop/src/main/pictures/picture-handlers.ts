import { ipcMain } from "electron";
import type { PictureMaker } from "@packages/core/pictures/picture-maker";
import { toProblem } from "@packages/core/problem";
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

const start = (maker: PictureMaker, input: unknown): StartPictureResult => {
  const checked = pictureInputSchema.safeParse(input);
  return checked.success
    ? maker.start(checked.data.request, checked.data.references)
    : toProblem(checked.error);
};

export const registerPictureHandlers = (maker: PictureMaker): void => {
  ipcMain.handle(CLEAR_PICTURE_CHANNEL, maker.clear);
  ipcMain.handle(READ_PICTURE_CHANNEL, maker.state);
  ipcMain.handle(START_PICTURE_CHANNEL, (_event, input: unknown) => start(maker, input));
  ipcMain.handle(STOP_PICTURE_CHANNEL, maker.stop);
};
