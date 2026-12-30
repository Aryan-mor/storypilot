import { BrowserWindow, screen } from "electron";
import { hasCursorMoved, type BlackScreenHost } from "./black-screen-controller";

const CURSOR_POLL_MS = 250;

const BLACK_SCREEN_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>black-screen</title>
<style>
html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  background: #000;
  cursor: none;
  overflow: hidden;
  user-select: none;
}
</style>
</head>
<body>
<script>
(() => {
  let dismissed = false;
  let startX = null;
  let startY = null;
  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    document.title = "dismiss";
  };
  const onMove = (event) => {
    if (startX === null || startY === null) {
      startX = event.screenX;
      startY = event.screenY;
      return;
    }
    if (Math.abs(event.screenX - startX) >= 2 || Math.abs(event.screenY - startY) >= 2) {
      dismiss();
    }
  };
  window.addEventListener("keydown", dismiss, { capture: true, once: true });
  window.addEventListener("mousedown", dismiss, { capture: true, once: true });
  window.addEventListener("wheel", dismiss, { capture: true, once: true });
  window.addEventListener("touchstart", dismiss, { capture: true, once: true });
  window.addEventListener("mousemove", onMove, { capture: true });
  window.addEventListener("pointermove", onMove, { capture: true });
})();
</script>
</body>
</html>`;

/**
 * Electron host that covers every connected display with a black fullscreen window.
 * Never turns off displays or changes system power state (never uses SC_MONITORPOWER).
 */
export const createElectronBlackScreenHost = (getIdleSeconds: () => number): BlackScreenHost => {
  let windows: BrowserWindow[] = [];
  let cursorTimer: ReturnType<typeof setInterval> | null = null;
  let closing = false;

  const stopCursorPoll = (): void => {
    if (cursorTimer !== null) {
      clearInterval(cursorTimer);
      cursorTimer = null;
    }
  };

  const closeWindows = (): void => {
    stopCursorPoll();
    closing = true;
    const current = windows;
    windows = [];
    for (const win of current) {
      if (!win.isDestroyed()) {
        win.destroy();
      }
    }
    closing = false;
  };

  const openWindows = (onDismiss: () => void): void => {
    closeWindows();
    const url = `data:text/html;charset=utf-8,${encodeURIComponent(BLACK_SCREEN_HTML)}`;
    const startCursor = screen.getCursorScreenPoint();
    const created: BrowserWindow[] = [];

    for (const display of screen.getAllDisplays()) {
      const { bounds } = display;
      const win = new BrowserWindow({
        alwaysOnTop: true,
        backgroundColor: "#000000",
        closable: true,
        frame: false,
        fullscreen: true,
        height: bounds.height,
        movable: false,
        resizable: false,
        show: false,
        skipTaskbar: true,
        title: "StoryPilot Night Screen",
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
        width: bounds.width,
        x: bounds.x,
        y: bounds.y,
      });
      win.setAlwaysOnTop(true, "screen-saver");
      win.setMenuBarVisibility(false);
      win.on("ready-to-show", () => {
        if (!closing && !win.isDestroyed()) {
          win.show();
          win.focus();
        }
      });
      win.webContents.on("before-input-event", (_event, input) => {
        if (input.type === "keyDown") {
          onDismiss();
        }
      });
      win.webContents.on("page-title-updated", (event, title) => {
        event.preventDefault();
        if (title === "dismiss") {
          onDismiss();
        }
      });
      win.on("closed", () => {
        if (!closing) {
          onDismiss();
        }
      });
      void win.loadURL(url);
      created.push(win);
    }

    windows = created;
    cursorTimer = setInterval(() => {
      if (hasCursorMoved(startCursor, screen.getCursorScreenPoint())) {
        onDismiss();
      }
    }, CURSOR_POLL_MS);
  };

  return {
    closeWindows,
    getIdleSeconds,
    openWindows,
  };
};
