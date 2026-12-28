import { ipcMain } from "electron";
import type { PictureMaker } from "@packages/core/pictures/picture-maker";
import { attempt, type Problem } from "@packages/core/problem";
import { chooseOutfit, drawOutfit } from "@packages/core/worlds/outfit-pictures";
import type { Database } from "@packages/db/database";
import { CHOOSE_OUTFIT_CHANNEL, DRAW_OUTFIT_CHANNEL } from "../../shared/world-channels";
import { chooseOutfitInputSchema, drawOutfitInputSchema } from "../../shared/worlds";

interface OutfitTools {
  db: Database;
  folder: string;
  pictures: PictureMaker;
}

const choose = (tools: OutfitTools, input: unknown): Promise<Problem | { ok: true }> =>
  attempt(() => {
    const { bytes, kindId } = chooseOutfitInputSchema.parse(input);
    return chooseOutfit(tools, kindId, bytes);
  });

const draw = (tools: OutfitTools, input: unknown): Promise<Problem | { ok: true }> =>
  attempt(() => {
    const { kindId, note } = drawOutfitInputSchema.parse(input);
    return drawOutfit(tools, kindId, note);
  });

export const registerOutfitHandlers = (tools: OutfitTools): void => {
  ipcMain.handle(CHOOSE_OUTFIT_CHANNEL, (_event, input: unknown) => choose(tools, input));
  ipcMain.handle(DRAW_OUTFIT_CHANNEL, (_event, input: unknown) => draw(tools, input));
};
