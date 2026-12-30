import { existsSync } from "node:fs";
import path from "node:path";

/** Every font that measuring and drawing text needs. Add a new font here and to assets/fonts. */
export const FONT_FILE = {
  vazirmatnExtraBold: "Vazirmatn-ExtraBold.ttf",
} as const;

export type FontName = keyof typeof FONT_FILE;

/**
 * The desktop app, in development and installed, keeps the fonts beside its main bundle.
 * Running this package from its source reads them from assets/fonts.
 */
export const fontsDirOf = (moduleDir: string): string => {
  const beside = path.join(moduleDir, "fonts");
  if (existsSync(beside)) {
    return beside;
  }
  const source = path.resolve(moduleDir, "../assets/fonts");
  return existsSync(source) ? source : beside;
};

/** The file of one font. Fails with the path that was looked at when it is missing. */
export const fontPath = (font: FontName, fontsDir = fontsDirOf(import.meta.dirname)): string => {
  const file = path.join(fontsDir, FONT_FILE[font]);
  if (!existsSync(file)) {
    throw new Error(`The font ${FONT_FILE[font]} is missing: ${file}`);
  }
  return file;
};

/** Fails when a folder lacks any font that the renderer needs. */
export const mustHaveFonts = (fontsDir: string): void => {
  const missing = Object.values(FONT_FILE).filter((name) => !existsSync(path.join(fontsDir, name)));
  if (missing.length > 0) {
    throw new Error(`Missing fonts in ${fontsDir}: ${missing.join(", ")}`);
  }
};
