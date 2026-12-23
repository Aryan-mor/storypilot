import type { TitleBarOverlayOptions } from "electron";

/** Must match `--titlebar-height` in the renderer's `main.css`. */
export const TITLE_BAR_HEIGHT = 44;

/** Hex copies of the `--sidebar` and `--foreground` colors: the native buttons cannot read CSS. */
const OVERLAY_COLORS = {
  dark: { color: "#17191e", symbolColor: "#eceef2" },
  light: { color: "#e6e8ec", symbolColor: "#1c1f26" },
} as const;

export const windowBackground = (isDark: boolean): string =>
  OVERLAY_COLORS[isDark ? "dark" : "light"].color;

/** Colors and height of the native minimize, maximize and close buttons. */
export const titleBarOverlay = (isDark: boolean): TitleBarOverlayOptions => ({
  ...OVERLAY_COLORS[isDark ? "dark" : "light"],
  height: TITLE_BAR_HEIGHT,
});
