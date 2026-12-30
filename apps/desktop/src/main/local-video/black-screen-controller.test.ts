import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBlackScreenController, hasCursorMoved } from "./black-screen-controller";

const setup = () => {
  let idleSeconds = 0;
  let openCount = 0;
  let closeCount = 0;
  let lastDismiss: (() => void) | null = null;
  let reentrantOnClose = false;
  let throwOnOpen = false;

  const controller = createBlackScreenController(
    {
      closeWindows: () => {
        closeCount += 1;
        if (reentrantOnClose) {
          lastDismiss?.();
        }
      },
      getIdleSeconds: () => idleSeconds,
      openWindows: (onDismiss) => {
        if (throwOnOpen) {
          throw new Error("no display");
        }
        openCount += 1;
        lastDismiss = onDismiss;
      },
    },
    { now: () => Date.now(), pollMs: 1000 },
  );

  return {
    controller,
    dismissFromHost: () => {
      lastDismiss?.();
    },
    getCloseCount: () => closeCount,
    getOpenCount: () => openCount,
    setIdleSeconds: (value: number) => {
      idleSeconds = value;
    },
    setReentrantOnClose: (value: boolean) => {
      reentrantOnClose = value;
    },
    setThrowOnOpen: (value: boolean) => {
      throwOnOpen = value;
    },
  };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-30T23:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("black screen controller", () => {
  it("stays closed while inactive", () => {
    const env = setup();
    env.controller.setActive(false);
    vi.advanceTimersByTime(10 * 60_000);
    expect(env.controller.isActive()).toBe(false);
    expect(env.controller.isVisible()).toBe(false);
    expect(env.getOpenCount()).toBe(0);
    expect(env.getCloseCount()).toBe(0);
  });

  it("opens when activated and closes on user input", () => {
    const env = setup();
    env.controller.setActive(true, 3);
    expect(env.controller.isActive()).toBe(true);
    expect(env.controller.isVisible()).toBe(true);
    expect(env.getOpenCount()).toBe(1);

    env.dismissFromHost();
    expect(env.controller.isVisible()).toBe(false);
    expect(env.getCloseCount()).toBe(1);

    // Duplicate dismiss callbacks are ignored.
    env.dismissFromHost();
    expect(env.getCloseCount()).toBe(1);
  });

  it("does not force-reopen when setActive(true) is called again while dismissed", () => {
    const env = setup();
    env.controller.setActive(true, 3);
    env.dismissFromHost();
    env.controller.setActive(true, 3);
    expect(env.controller.isVisible()).toBe(false);
    expect(env.getOpenCount()).toBe(1);
  });

  it("reopens after 3 idle minutes while still active, and can dismiss/reopen again", () => {
    const env = setup();
    env.controller.setActive(true, 3);
    env.dismissFromHost();

    // Not idle long enough at 2:59.
    env.setIdleSeconds(179);
    vi.advanceTimersByTime(179_000);
    expect(env.controller.isVisible()).toBe(false);

    // Even if elapsed time hits 3 minutes, OS idle time must also be >= 180s.
    vi.advanceTimersByTime(10_000);
    expect(env.controller.isVisible()).toBe(false);

    // Once both reach 3 minutes, it reopens.
    env.setIdleSeconds(180);
    vi.advanceTimersByTime(1000);
    expect(env.controller.isVisible()).toBe(true);
    expect(env.getOpenCount()).toBe(2);

    // Dismiss a second time: must wait another full 3 minutes even if OS idle stayed high.
    env.dismissFromHost();
    expect(env.controller.isVisible()).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(env.controller.isVisible()).toBe(false);
    vi.advanceTimersByTime(120_000);
    expect(env.controller.isVisible()).toBe(true);
    expect(env.getOpenCount()).toBe(3);
  });

  it("respects a custom idleMinutes duration", () => {
    const env = setup();
    env.controller.setActive(true, 5);
    env.dismissFromHost();

    env.setIdleSeconds(180);
    vi.advanceTimersByTime(3 * 60_000);
    expect(env.controller.isVisible()).toBe(false);

    env.setIdleSeconds(300);
    vi.advanceTimersByTime(2 * 60_000);
    expect(env.controller.isVisible()).toBe(true);
    expect(env.getOpenCount()).toBe(2);
  });

  it("closes when deactivated and never reopens afterwards", () => {
    const env = setup();
    env.controller.setActive(true, 3);
    env.controller.setActive(false);
    expect(env.controller.isActive()).toBe(false);
    expect(env.controller.isVisible()).toBe(false);
    expect(env.getCloseCount()).toBe(1);

    env.setIdleSeconds(600);
    vi.advanceTimersByTime(10 * 60_000);
    expect(env.controller.isVisible()).toBe(false);
    expect(env.getOpenCount()).toBe(1);
  });

  it("cancels pending reopen when deactivated while dismissed", () => {
    const env = setup();
    env.controller.setActive(true, 3);
    env.dismissFromHost();
    expect(env.controller.isVisible()).toBe(false);

    env.controller.setActive(false);
    env.setIdleSeconds(600);
    vi.advanceTimersByTime(10 * 60_000);
    expect(env.controller.isVisible()).toBe(false);
    expect(env.getOpenCount()).toBe(1);
  });

  it("handles re-entrant dismiss during closeWindows without looping or scheduling reopen", () => {
    const env = setup();
    env.setReentrantOnClose(true);
    env.controller.setActive(true, 3);
    env.controller.setActive(false);
    expect(env.controller.isVisible()).toBe(false);
    expect(env.getCloseCount()).toBe(1);

    env.setIdleSeconds(600);
    vi.advanceTimersByTime(10 * 60_000);
    expect(env.getOpenCount()).toBe(1);
  });

  it("resets visible state cleanly if opening windows throws", () => {
    const env = setup();
    env.setThrowOnOpen(true);
    env.controller.setActive(true, 3);
    expect(env.controller.isVisible()).toBe(false);
    expect(env.getCloseCount()).toBe(1);
  });

  it("detects cursor movement beyond the jitter threshold", () => {
    expect(hasCursorMoved({ x: 100, y: 100 }, { x: 100, y: 100 })).toBe(false);
    expect(hasCursorMoved({ x: 100, y: 100 }, { x: 101, y: 100 })).toBe(false);
    expect(hasCursorMoved({ x: 100, y: 100 }, { x: 102, y: 100 })).toBe(true);
    expect(hasCursorMoved({ x: 100, y: 100 }, { x: 100, y: 98 })).toBe(true);
  });
});
