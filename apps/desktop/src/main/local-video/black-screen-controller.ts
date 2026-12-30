/** Screen coordinate in pixels. */
export interface ScreenPoint {
  x: number;
  y: number;
}

/** Injectable window host so the controller can be unit-tested without opening real windows. */
export interface BlackScreenHost {
  closeWindows: () => void;
  getIdleSeconds: () => number;
  openWindows: (onDismiss: () => void) => void;
}

/** Options for the black fullscreen overlay controller. */
export interface BlackScreenControllerOptions {
  now?: () => number;
  pollMs?: number;
}

/** Controller state returned for inspection and tests. */
export interface BlackScreenController {
  dismiss: () => void;
  isActive: () => boolean;
  isVisible: () => boolean;
  setActive: (on: boolean, idleMinutes?: number) => void;
}

const DEFAULT_IDLE_MINUTES = 3;
const DEFAULT_POLL_MS = 5000;
const CURSOR_MOVE_THRESHOLD_PX = 2;

/** Returns true when the cursor moved enough to dismiss the overlay. */
export const hasCursorMoved = (start: ScreenPoint, current: ScreenPoint): boolean =>
  Math.abs(current.x - start.x) >= CURSOR_MOVE_THRESHOLD_PX ||
  Math.abs(current.y - start.y) >= CURSOR_MOVE_THRESHOLD_PX;

/**
 * Manages the opt-in black fullscreen overlay for the night render queue.
 * Opens while active, closes on user input, reopens after idleMinutes of inactivity,
 * and never reopens after the queue ends or is stopped.
 */
export const createBlackScreenController = (
  host: BlackScreenHost,
  { now = Date.now, pollMs = DEFAULT_POLL_MS }: BlackScreenControllerOptions = {},
): BlackScreenController => {
  let active = false;
  let visible = false;
  let idleMinutes = DEFAULT_IDLE_MINUTES;
  let dismissedAt: number | null = null;
  let watchTimer: ReturnType<typeof setInterval> | null = null;

  const stopWatch = (): void => {
    if (watchTimer !== null) {
      clearInterval(watchTimer);
      watchTimer = null;
    }
  };

  const open = (): void => {
    stopWatch();
    if (!active || visible) {
      return;
    }
    visible = true;
    dismissedAt = null;
    try {
      host.openWindows(dismiss);
    } catch {
      visible = false;
      host.closeWindows();
    }
  };

  const checkIdle = (): void => {
    if (!active || visible || dismissedAt === null) {
      stopWatch();
      return;
    }
    const idleSeconds = idleMinutes * 60;
    const idleMs = idleSeconds * 1000;
    // Require both OS idle time and local elapsed time so synthetic events cannot flicker reopen.
    if (host.getIdleSeconds() >= idleSeconds && now() - dismissedAt >= idleMs) {
      open();
    }
  };

  const startWatch = (): void => {
    stopWatch();
    watchTimer = setInterval(checkIdle, pollMs);
  };

  const dismiss = (): void => {
    if (!visible) {
      return;
    }
    visible = false;
    host.closeWindows();
    if (!active) {
      stopWatch();
      dismissedAt = null;
      return;
    }
    dismissedAt = now();
    startWatch();
  };

  const setActive = (on: boolean, nextIdleMinutes = DEFAULT_IDLE_MINUTES): void => {
    idleMinutes = Math.max(1, nextIdleMinutes);
    if (!on) {
      active = false;
      dismissedAt = null;
      stopWatch();
      if (visible) {
        visible = false;
        host.closeWindows();
      }
      return;
    }
    if (active) {
      return;
    }
    active = true;
    open();
  };

  return {
    dismiss,
    isActive: () => active,
    isVisible: () => visible,
    setActive,
  };
};
