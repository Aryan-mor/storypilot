import { spawnSync, type ChildProcess } from "node:child_process";

/** How long output can still come after a program ended. A program that it left can hold it open. */
const DRAIN_MS = 2000;

/** What `spawn` needs so that `killTree` can end everything. */
export const TREE_OPTIONS = {
  // Its own group, so that the whole group can be ended. Windows uses taskkill instead.
  detached: process.platform !== "win32",
  windowsHide: true,
} as const;

/** Also ends what the program started, which would go on without it. */
export const killTree = ({ pid }: ChildProcess): void => {
  if (pid === undefined) {
    return;
  }
  if (process.platform === "win32") {
    // Sync, so that it is done also when the app is quitting.
    spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true });
    return;
  }
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    // Already gone.
  }
};

/** Closes the output soon after the program ended, so that `close` always comes. */
export const dropLateOutput = (child: ChildProcess): void => {
  child.on("exit", () => {
    setTimeout(() => {
      child.stdout?.destroy();
      child.stderr?.destroy();
    }, DRAIN_MS).unref();
  });
};
