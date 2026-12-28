import { homedir } from "node:os";
import path from "node:path";

const NAME = "tabgate";

/** Where this system keeps the data of a program. */
export const dataFolder = (
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
): string => {
  if (platform === "win32") {
    return path.join(env.APPDATA ?? path.join(home, "AppData", "Roaming"), NAME);
  }
  if (platform === "darwin") {
    return path.join(home, "Library", "Application Support", NAME);
  }
  return path.join(env.XDG_CONFIG_HOME ?? path.join(home, ".config"), NAME);
};
