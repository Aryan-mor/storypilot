import { ipcMain } from "electron";
import { attempt } from "@packages/core/problem";
import {
  approveStoryScript,
  changeScript,
  startScript,
  type ScriptTools,
} from "@packages/core/scripts/write-script";
import {
  APPROVE_SCRIPT_CHANNEL,
  CHANGE_SCRIPT_CHANNEL,
  START_SCRIPT_CHANNEL,
} from "../../shared/script-channels";
import { scriptApprovalSchema, scriptChangeSchema, scriptWishSchema } from "../../shared/scripts";

export const registerScriptHandlers = (tools: ScriptTools): void => {
  ipcMain.handle(APPROVE_SCRIPT_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { scriptId, storyId } = scriptApprovalSchema.parse(input);
      approveStoryScript(tools.db, storyId, scriptId);
      return { ok: true };
    }),
  );
  ipcMain.handle(CHANGE_SCRIPT_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { notes, storyId } = scriptChangeSchema.parse(input);
      return changeScript(tools, storyId, notes);
    }),
  );
  ipcMain.handle(START_SCRIPT_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { storyId, ...wish } = scriptWishSchema.parse(input);
      return startScript(tools, storyId, wish);
    }),
  );
};
