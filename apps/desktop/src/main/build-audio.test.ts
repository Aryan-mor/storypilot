import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
  audioDirOf,
  MUSIC_FILE,
  musicPath,
  mustHaveAudio,
  SFX_FILE,
  sfxPath,
} from "@packages/render/audio";
import config from "../../electron.vite.config";

let folder = "";

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-build-audio-"));
});

afterEach(() => {
  rmSync(folder, { force: true, recursive: true });
});

const writeDesktopBundle = async (dir: string): Promise<void> => {
  if (typeof config === "function" || config instanceof Promise) {
    throw new Error("The build config is expected to be an object");
  }
  const plugins = (config.main?.plugins ?? []).flat();
  const plugin = plugins.find(
    (item) =>
      typeof item === "object" && item !== null && "name" in item && item.name === "copy-files",
  );
  if (typeof plugin !== "object" || plugin === null || !("writeBundle" in plugin)) {
    throw new Error("The build no longer copies the files of the main bundle");
  }
  const hook = plugin.writeBundle;
  if (typeof hook !== "function") {
    throw new Error("The build copies its files in an unexpected way");
  }
  await Reflect.apply(hook, {}, [{ dir }, {}]);
};

it("puts every audio file where the development and the installed app read it", async () => {
  const main = path.join(folder, "app.asar", "out", "main");
  await writeDesktopBundle(main);
  const resolved = audioDirOf(main);
  expect(resolved).toBe(path.join(main, "audio"));
  expect(() => {
    mustHaveAudio(resolved);
  }).not.toThrow();
  const source = path.resolve(import.meta.dirname, "../../../../packages/render/assets/audio");
  expect(musicPath("tense", resolved)).toBe(path.join(main, "audio", MUSIC_FILE.tense));
  expect(sfxPath("whoosh", resolved)).toBe(path.join(main, "audio", SFX_FILE.whoosh));
  for (const name of [...Object.values(MUSIC_FILE), ...Object.values(SFX_FILE)]) {
    expect(
      readFileSync(path.join(resolved, name)).equals(readFileSync(path.join(source, name))),
    ).toBe(true);
  }
}, 15_000);

it("detects a desktop output that lost an audio file", async () => {
  const main = path.join(folder, "out", "main");
  await writeDesktopBundle(main);
  rmSync(path.join(main, "audio", MUSIC_FILE.tense));
  expect(() => {
    mustHaveAudio(audioDirOf(main));
  }).toThrow(MUSIC_FILE.tense);
}, 15_000);
