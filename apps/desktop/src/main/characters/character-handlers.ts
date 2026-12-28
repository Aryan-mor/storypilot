import { ipcMain } from "electron";
import { approveCharacterSheet, chooseSheet, startSheet } from "@packages/core/characters/sheets";
import type { PictureMaker } from "@packages/core/pictures/picture-maker";
import { attempt, type Problem } from "@packages/core/problem";
import type { Database } from "@packages/db/database";
import man from "../../../resources/clothes-man.jpg?asset";
import woman from "../../../resources/clothes-woman.jpg?asset";
import {
  APPROVE_SHEET_CHANNEL,
  CHOOSE_SHEET_CHANNEL,
  START_SHEET_CHANNEL,
} from "../../shared/character-channels";
import {
  approvalInputSchema,
  chooseSheetInputSchema,
  drawSheetInputSchema,
} from "../../shared/characters";

interface CharacterTools {
  db: Database;
  folder: string;
  pictures: PictureMaker;
}

const start = (tools: CharacterTools, input: unknown): Promise<Problem | { ok: true }> =>
  attempt(() => {
    const { note, sheet } = drawSheetInputSchema.parse(input);
    return startSheet({ ...tools, clothes: { real: { man, woman } } }, sheet, note);
  });

const choose = (tools: CharacterTools, input: unknown): Promise<Problem | { ok: true }> =>
  attempt(() => {
    const { bytes, sheet } = chooseSheetInputSchema.parse(input);
    return chooseSheet(tools, sheet, bytes);
  });

const approve = (db: Database, input: unknown): Promise<Problem | { ok: true }> =>
  attempt(() => {
    const { picture, sheet } = approvalInputSchema.parse(input);
    approveCharacterSheet(db, sheet, picture);
    return { ok: true };
  });

export const registerCharacterHandlers = (tools: CharacterTools): void => {
  ipcMain.handle(APPROVE_SHEET_CHANNEL, (_event, input: unknown) => approve(tools.db, input));
  ipcMain.handle(CHOOSE_SHEET_CHANNEL, (_event, input: unknown) => choose(tools, input));
  ipcMain.handle(START_SHEET_CHANNEL, (_event, input: unknown) => start(tools, input));
};
