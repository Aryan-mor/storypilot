import { ipcMain } from "electron";
import { chooseFacePhoto } from "@packages/core/characters/face-photo";
import { chooseLookReference } from "@packages/core/characters/look-reference";
import { approveCharacterSheet, chooseSheet, startSheet } from "@packages/core/characters/sheets";
import type { PictureMaker } from "@packages/core/pictures/picture-maker";
import { attempt, type Problem } from "@packages/core/problem";
import type { Database } from "@packages/db/database";
import {
  APPROVE_SHEET_CHANNEL,
  CHOOSE_FACE_PHOTO_CHANNEL,
  CHOOSE_LOOK_REFERENCE_CHANNEL,
  CHOOSE_SHEET_CHANNEL,
  START_SHEET_CHANNEL,
} from "../../shared/character-channels";
import {
  approvalInputSchema,
  chooseFacePhotoInputSchema,
  chooseLookReferenceInputSchema,
  chooseSheetInputSchema,
  drawSheetInputSchema,
} from "../../shared/characters";
import { CLOTHES_FILES } from "./clothes-files";

interface CharacterTools {
  db: Database;
  folder: string;
  pictures: PictureMaker;
}

const start = (tools: CharacterTools, input: unknown): Promise<Problem | { ok: true }> =>
  attempt(() => {
    const { note, sheet } = drawSheetInputSchema.parse(input);
    return startSheet({ ...tools, clothes: CLOTHES_FILES }, sheet, note);
  });

const choose = (tools: CharacterTools, input: unknown): Promise<Problem | { ok: true }> =>
  attempt(() => {
    const { bytes, sheet } = chooseSheetInputSchema.parse(input);
    return chooseSheet(tools, sheet, bytes);
  });

const chooseFace = (tools: CharacterTools, input: unknown): Promise<Problem | { ok: true }> =>
  attempt(() => {
    const { bytes, characterId } = chooseFacePhotoInputSchema.parse(input);
    return chooseFacePhoto(tools, characterId, bytes);
  });

const chooseReference = (tools: CharacterTools, input: unknown): Promise<Problem | { ok: true }> =>
  attempt(() => {
    const { bytes, lookId } = chooseLookReferenceInputSchema.parse(input);
    return chooseLookReference(tools, lookId, bytes);
  });

const approve = (db: Database, input: unknown): Promise<Problem | { ok: true }> =>
  attempt(() => {
    const { picture, sheet } = approvalInputSchema.parse(input);
    approveCharacterSheet(db, sheet, picture);
    return { ok: true };
  });

export const registerCharacterHandlers = (tools: CharacterTools): void => {
  ipcMain.handle(APPROVE_SHEET_CHANNEL, (_event, input: unknown) => approve(tools.db, input));
  ipcMain.handle(CHOOSE_FACE_PHOTO_CHANNEL, (_event, input: unknown) => chooseFace(tools, input));
  ipcMain.handle(CHOOSE_LOOK_REFERENCE_CHANNEL, (_event, input: unknown) =>
    chooseReference(tools, input),
  );
  ipcMain.handle(CHOOSE_SHEET_CHANNEL, (_event, input: unknown) => choose(tools, input));
  ipcMain.handle(START_SHEET_CHANNEL, (_event, input: unknown) => start(tools, input));
};
