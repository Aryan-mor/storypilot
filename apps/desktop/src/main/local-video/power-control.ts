import { powerMonitor, powerSaveBlocker } from "electron";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { AfterAction, PowerControl } from "@packages/core/render-queue/render-queue";
import { createElectronBlackScreenHost } from "./black-screen";
import { createBlackScreenController } from "./black-screen-controller";

const run = promisify(execFile);

/**
 * Safe power control for the render queue.
 * Keeps the system awake with Electron's `prevent-app-suspension` (allows display timeout).
 * Uses an opt-in black fullscreen overlay instead of turning displays off.
 * Never sends SC_MONITORPOWER (triggers Modern Standby on this laptop).
 */
export const createDesktopPowerControl = (): PowerControl => {
  let blockerId: number | null = null;
  const blackScreen = createBlackScreenController(
    createElectronBlackScreenHost(() => powerMonitor.getSystemIdleTime()),
  );

  const keepAwake = (on: boolean): void => {
    if (on && blockerId === null) {
      blockerId = powerSaveBlocker.start("prevent-app-suspension");
      return;
    }
    if (!on && blockerId !== null) {
      if (powerSaveBlocker.isStarted(blockerId)) {
        powerSaveBlocker.stop(blockerId);
      }
      blockerId = null;
    }
  };

  const runAfterAction = async (action: AfterAction): Promise<void> => {
    if (action === "nothing") {
      return;
    }
    if (process.platform === "win32") {
      if (action === "hibernate") {
        await run("shutdown", ["/h"], { windowsHide: true });
      } else if (action === "shutdown") {
        await run("shutdown", ["/s", "/t", "0"], { windowsHide: true });
      } else {
        await run(
          "powershell.exe",
          [
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)",
          ],
          { windowsHide: true },
        );
      }
    }
  };

  return {
    getIdleSeconds: () => powerMonitor.getSystemIdleTime(),
    keepAwake,
    runAfterAction,
    setBlackScreen: (on, idleMinutes) => {
      blackScreen.setActive(on, idleMinutes);
    },
  };
};
