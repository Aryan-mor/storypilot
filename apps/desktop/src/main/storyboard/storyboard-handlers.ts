import { ipcMain } from "electron";
import { attempt } from "@packages/core/problem";
import type { PictureQueue } from "@packages/core/storyboard/picture-queue";
import { approvePictures } from "@packages/core/storyboard/storyboard";
import type { Database } from "@packages/db/database";
import { drawInputSchema, pictureApprovalSchema, type QueueState } from "../../shared/storyboard";
import {
  APPROVE_PICTURE_CHANNEL,
  CLEAR_QUEUE_CHANNEL,
  DRAW_PICTURES_CHANNEL,
  QUEUE_STATE_CHANNEL,
  READ_QUEUE_CHANNEL,
  STOP_QUEUE_CHANNEL,
} from "../../shared/storyboard-channels";
import { sendToWindows } from "../send-to-windows";

export const showQueueState = (state: QueueState): void => {
  sendToWindows(QUEUE_STATE_CHANNEL, state);
};

export const registerStoryboardHandlers = (db: Database, queue: PictureQueue): void => {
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
  ipcMain.handle(CLEAR_QUEUE_CHANNEL, queue.clear);
  ipcMain.handle(READ_QUEUE_CHANNEL, queue.state);
  ipcMain.handle(STOP_QUEUE_CHANNEL, queue.stop);
};
