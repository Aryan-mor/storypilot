import { ipcMain } from "electron";
import { attempt } from "@packages/core/problem";
import type { PictureQueue } from "@packages/core/storyboard/picture-queue";
import {
  approvePictures,
  choosePicture,
  takeNewPlace,
  takeNewSheet,
} from "@packages/core/storyboard/storyboard";
import type { Database } from "@packages/db/database";
import {
  choosePictureSchema,
  drawInputSchema,
  pictureApprovalSchema,
  takePlaceSchema,
  takeSheetSchema,
  type QueueState,
} from "../../shared/storyboard";
import {
  APPROVE_PICTURE_CHANNEL,
  CHOOSE_PICTURE_CHANNEL,
  CLEAR_QUEUE_CHANNEL,
  DRAW_PICTURES_CHANNEL,
  QUEUE_STATE_CHANNEL,
  READ_QUEUE_CHANNEL,
  STOP_QUEUE_CHANNEL,
  TAKE_PLACE_CHANNEL,
  TAKE_SHEET_CHANNEL,
} from "../../shared/storyboard-channels";
import { sendToWindows } from "../send-to-windows";

export const showQueueState = (state: QueueState): void => {
  sendToWindows(QUEUE_STATE_CHANNEL, state);
};

interface StoryboardTools {
  db: Database;
  folder: string;
  queue: PictureQueue;
}

export const registerStoryboardHandlers = ({ db, folder, queue }: StoryboardTools): void => {
  ipcMain.handle(CHOOSE_PICTURE_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { bytes, episodeId, itemId } = choosePictureSchema.parse(input);
      return choosePicture({ db, folder }, episodeId, itemId, bytes);
    }),
  );
  ipcMain.handle(APPROVE_PICTURE_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { episodeId, pictures } = pictureApprovalSchema.parse(input);
      approvePictures(db, episodeId, pictures);
      return { ok: true };
    }),
  );
  ipcMain.handle(DRAW_PICTURES_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { episodeId, itemId, kind, note } = drawInputSchema.parse(input);
      return queue.draw(episodeId, { itemId, kind, note });
    }),
  );
  ipcMain.handle(TAKE_PLACE_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { episodeId, ...seen } = takePlaceSchema.parse(input);
      takeNewPlace(db, episodeId, seen);
      return { ok: true };
    }),
  );
  ipcMain.handle(TAKE_SHEET_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { episodeId, lookId, picture } = takeSheetSchema.parse(input);
      takeNewSheet(db, episodeId, lookId, picture);
      return { ok: true };
    }),
  );
  ipcMain.handle(CLEAR_QUEUE_CHANNEL, queue.clear);
  ipcMain.handle(READ_QUEUE_CHANNEL, queue.state);
  ipcMain.handle(STOP_QUEUE_CHANNEL, queue.stop);
};
