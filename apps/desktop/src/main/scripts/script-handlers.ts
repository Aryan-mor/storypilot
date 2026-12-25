import { ipcMain } from "electron";
import { attempt } from "@packages/core/problem";
import {
  approveEpisodeScript,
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
      const { episodeId, scriptId } = scriptApprovalSchema.parse(input);
      approveEpisodeScript(tools.db, episodeId, scriptId);
      return { ok: true };
    }),
  );
  ipcMain.handle(CHANGE_SCRIPT_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { episodeId, notes } = scriptChangeSchema.parse(input);
      return changeScript(tools, episodeId, notes);
    }),
  );
  ipcMain.handle(START_SCRIPT_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { episodeId, ...wish } = scriptWishSchema.parse(input);
      return startScript(tools, episodeId, wish);
    }),
  );
};
