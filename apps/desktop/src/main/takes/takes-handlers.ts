import { ipcMain } from "electron";
import { readFile } from "node:fs/promises";
import { attempt } from "@packages/core/problem";
import type { TakeMaker } from "@packages/core/takes/take-maker";
import { approveShotTake, deleteShotTake, listTakes } from "@packages/core/takes/takes";
import type { Database } from "@packages/db/database";
import type { TakeJob } from "../../shared/takes";
import {
  makeTakeInputSchema,
  openTakeInputSchema,
  readTakesInputSchema,
  takeActionInputSchema,
} from "../../shared/takes";
import {
  APPROVE_TAKE_CHANNEL,
  DELETE_TAKE_CHANNEL,
  MAKE_TAKE_CHANNEL,
  OPEN_TAKE_CHANNEL,
  READ_TAKES_CHANNEL,
  STOP_TAKE_CHANNEL,
  TAKE_STATE_CHANNEL,
} from "../../shared/takes-channels";
import { sendToWindows } from "../send-to-windows";

export const showTakeState = (job: TakeJob): void => {
  sendToWindows(TAKE_STATE_CHANNEL, job);
};

export const registerTakesHandlers = (db: Database, maker: TakeMaker): void => {
  ipcMain.handle(READ_TAKES_CHANNEL, (_event, input: unknown) => {
    const { episodeId } = readTakesInputSchema.parse(input);
    return { job: maker.state(), shots: listTakes(db, episodeId) };
  });
  ipcMain.handle(MAKE_TAKE_CHANNEL, (_event, input: unknown) =>
    attempt(() => maker.make(makeTakeInputSchema.parse(input))),
  );
  ipcMain.handle(STOP_TAKE_CHANNEL, maker.stop);
  ipcMain.handle(APPROVE_TAKE_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { episodeId, takeId } = takeActionInputSchema.parse(input);
      return { ok: true, take: approveShotTake(db, episodeId, takeId) };
    }),
  );
  ipcMain.handle(DELETE_TAKE_CHANNEL, (_event, input: unknown) =>
    attempt(async () => {
      const { episodeId, takeId } = takeActionInputSchema.parse(input);
      await deleteShotTake(db, maker.takesFolder(), episodeId, takeId);
      return { ok: true };
    }),
  );
  ipcMain.handle(OPEN_TAKE_CHANNEL, (_event, input: unknown) =>
    attempt(async () => {
      const { takeId } = openTakeInputSchema.parse(input);
      const file = await maker.find(takeId);
      if (!file) {
        throw new Error("The file of this shot video is missing");
      }
      return { ok: true, video: new Uint8Array(await readFile(file)) };
    }),
  );
};
