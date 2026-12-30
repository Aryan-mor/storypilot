import { app } from "electron";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  engineSettingsSchema,
  NO_ENGINE,
  type EngineSettings,
} from "@packages/local-video/engine-link";
import { writeJsonFile } from "../json-file";

/** A function, because the folder of the app is only known once it runs. */
const settingsFile = (): string => path.join(app.getPath("userData"), "local-video.json");

/** Without a readable file the user chooses the folder again. */
const read = (): EngineSettings => {
  try {
    return engineSettingsSchema.parse(JSON.parse(readFileSync(settingsFile(), "utf8")));
  } catch {
    return NO_ENGINE;
  }
};

export const localVideoStore = {
  read,
  write: (settings: EngineSettings): void => {
    writeJsonFile(settingsFile(), settings);
  },
};
