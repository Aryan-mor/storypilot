import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { audioDirOf, MUSIC_FILE, musicPath, mustHaveAudio, SFX_FILE, sfxPath } from "./audio";

let folder = "";

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-audio-"));
});

afterEach(() => {
  rmSync(folder, { force: true, recursive: true });
});

describe("audio assets", () => {
  it("finds every music and SFX file from the source of the package", () => {
    const source = path.resolve(import.meta.dirname, "../assets/audio");
    for (const name of [...Object.values(MUSIC_FILE), ...Object.values(SFX_FILE)]) {
      expect(readFileSync(path.join(source, name)).length).toBeGreaterThan(0);
    }
    expect(audioDirOf(import.meta.dirname)).toBe(source);
    expect(musicPath("none")).toBeUndefined();
    expect(musicPath("tense")).toBe(path.join(source, MUSIC_FILE.tense));
    expect(musicPath("orchestra")).toBe(path.join(source, MUSIC_FILE.orchestra));
    expect(sfxPath("none")).toBeUndefined();
    expect(sfxPath("whoosh")).toBe(path.join(source, SFX_FILE.whoosh));
    expect(sfxPath("shock")).toBe(path.join(source, SFX_FILE.shock));
  });

  it("reads the audio beside the desktop bundle, also when source audio is near", () => {
    const main = path.join(folder, "app.asar", "out", "main");
    mkdirSync(path.join(main, "audio"), { recursive: true });
    mkdirSync(path.join(folder, "app.asar", "out", "assets", "audio"), { recursive: true });
    expect(audioDirOf(main)).toBe(path.join(main, "audio"));
  });

  it("names every missing audio file and the folder of the desktop bundle", () => {
    const main = path.join(folder, "app.asar", "out", "main");
    mkdirSync(main, { recursive: true });
    expect(() => {
      mustHaveAudio(audioDirOf(main));
    }).toThrow(path.join(main, "audio"));
    expect(() => musicPath("tense", main)).toThrow(MUSIC_FILE.tense);
    expect(() => sfxPath("door", main)).toThrow(SFX_FILE.door);
  });

  it("gives every audio file of the source package a name here", () => {
    const source = path.resolve(import.meta.dirname, "../assets/audio");
    const files = readdirSync(source).filter((name) => /\.(ogg|mp3|wav)$/i.test(name));
    const expected = [...Object.values(MUSIC_FILE), ...Object.values(SFX_FILE)];
    expect(files.sort()).toEqual(expected.sort());
  });
});
