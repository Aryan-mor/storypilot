import { ipcMain } from "electron";
import { approveCharacterSheet, startSheet } from "@packages/core/characters/sheets";
import type { PictureMaker } from "@packages/core/pictures/picture-maker";
import { attempt, type Problem } from "@packages/core/problem";
import type { Database } from "@packages/db/database";
import { APPROVE_SHEET_CHANNEL, START_SHEET_CHANNEL } from "../../shared/character-channels";
import { approvalInputSchema, sheetInputSchema } from "../../shared/characters";

interface CharacterTools {
  db: Database;
  folder: string;
  pictures: PictureMaker;
}

const start = (tools: CharacterTools, input: unknown): Promise<Problem | { ok: true }> =>
  attempt(() => startSheet(tools, sheetInputSchema.parse(input)));

const approve = (db: Database, input: unknown): Promise<Problem | { ok: true }> =>
  attempt(() => {
    const { picture, ...sheet } = approvalInputSchema.parse(input);
    approveCharacterSheet(db, sheet, picture);
    return { ok: true };
  });

export const registerCharacterHandlers = (tools: CharacterTools): void => {
  ipcMain.handle(APPROVE_SHEET_CHANNEL, (_event, input: unknown) => approve(tools.db, input));
  ipcMain.handle(START_SHEET_CHANNEL, (_event, input: unknown) => start(tools, input));
};
