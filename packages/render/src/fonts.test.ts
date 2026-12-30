import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FONT_FILE, fontPath, fontsDirOf, mustHaveFonts } from "./fonts";

let folder = "";

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-fonts-"));
});

afterEach(() => {
  rmSync(folder, { force: true, recursive: true });
});

describe("fonts", () => {
  it("finds every font from the source of the package", () => {
    const source = path.resolve(import.meta.dirname, "../assets/fonts");
    for (const name of Object.values(FONT_FILE)) {
      expect(readFileSync(path.join(source, name)).length).toBeGreaterThan(0);
    }
    expect(fontsDirOf(import.meta.dirname)).toBe(source);
    for (const font of ["vazirmatnExtraBold"] as const) {
      expect(fontPath(font)).toBe(path.join(source, FONT_FILE[font]));
    }
  });

  it("reads the fonts beside the desktop bundle, also when source fonts are near", () => {
    const main = path.join(folder, "app.asar", "out", "main");
    mkdirSync(path.join(main, "fonts"), { recursive: true });
    mkdirSync(path.join(folder, "app.asar", "out", "assets", "fonts"), { recursive: true });
    expect(fontsDirOf(main)).toBe(path.join(main, "fonts"));
  });

  it("reads a source layout", () => {
    const source = path.join(folder, "render", "src");
    mkdirSync(source, { recursive: true });
    mkdirSync(path.join(folder, "render", "assets", "fonts"), { recursive: true });
    expect(fontsDirOf(source)).toBe(path.join(folder, "render", "assets", "fonts"));
  });

  it("names every missing font and the folder of the desktop bundle", () => {
    const main = path.join(folder, "app.asar", "out", "main");
    mkdirSync(main, { recursive: true });
    expect(() => {
      mustHaveFonts(fontsDirOf(main));
    }).toThrow(path.join(main, "fonts"));
    expect(() => fontPath("vazirmatnExtraBold", main)).toThrow(FONT_FILE.vazirmatnExtraBold);
  });

  it("gives every font file of the source package a name here", () => {
    const source = path.resolve(import.meta.dirname, "../assets/fonts");
    const files = readdirSync(source).filter((name) => /\.(ttf|otf|woff2?)$/i.test(name));
    expect(files.sort()).toEqual(Object.values(FONT_FILE).sort());
  });

  it("is the only place of the renderer that names a font file", () => {
    const others = readdirSync(import.meta.dirname).filter(
      (name) => name.endsWith(".ts") && !name.endsWith(".test.ts") && name !== "fonts.ts",
    );
    for (const name of others) {
      const text = readFileSync(path.join(import.meta.dirname, name), "utf8");
      expect(text, name).not.toMatch(/\.(ttf|otf|woff2?)\b/i);
    }
  });
});
