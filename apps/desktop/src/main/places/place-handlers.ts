import { ipcMain } from "electron";
import type { PictureMaker } from "@packages/core/pictures/picture-maker";
import {
  approvePlacePicture,
  choosePlacePicture,
  startPlacePicture,
} from "@packages/core/places/place-pictures";
import { attempt } from "@packages/core/problem";
import type { Database } from "@packages/db/database";
import {
  APPROVE_PLACE_CHANNEL,
  CHOOSE_PLACE_CHANNEL,
  START_PLACE_CHANNEL,
} from "../../shared/place-channels";
import { choosePlaceSchema, drawPlaceSchema, placeApprovalSchema } from "../../shared/places";

interface PlaceTools {
  db: Database;
  folder: string;
  pictures: PictureMaker;
}

export const registerPlaceHandlers = (tools: PlaceTools): void => {
  ipcMain.handle(APPROVE_PLACE_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { picture, placeId } = placeApprovalSchema.parse(input);
      approvePlacePicture(tools.db, placeId, picture);
      return { ok: true };
    }),
  );
  ipcMain.handle(CHOOSE_PLACE_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { bytes, placeId } = choosePlaceSchema.parse(input);
      return choosePlacePicture(tools, placeId, bytes);
    }),
  );
  ipcMain.handle(START_PLACE_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { note, placeId } = drawPlaceSchema.parse(input);
      return startPlacePicture(tools, placeId, note);
    }),
  );
};
