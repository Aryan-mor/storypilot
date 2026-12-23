import { app, BrowserWindow, dialog } from "electron";
import { toProblem } from "@packages/core/problem";
import { startCore } from "./core/start-core";
import { registerThemeHandler } from "./theme";
import { registerVoiceHandlers } from "./voice/voice-handlers";
import { openMainWindow } from "./window";

const openIfNone = (): void => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void openMainWindow();
  }
};

const focusExisting = (): void => {
  const [window] = BrowserWindow.getAllWindows();
  if (window?.isMinimized()) {
    window.restore();
  }
  window?.focus();
};

const start = async (): Promise<void> => {
  await app.whenReady();
  registerThemeHandler();
  registerVoiceHandlers();
  await startCore();
  await openMainWindow();
  app.on("activate", openIfNone);
};

const stopWithProblem = (error: unknown): void => {
  dialog.showErrorBox("StoryPilot could not start", toProblem(error).problem);
  app.exit(1);
};

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

if (app.requestSingleInstanceLock()) {
  app.on("second-instance", focusExisting);
  start().catch(stopWithProblem);
} else {
  app.quit();
}
