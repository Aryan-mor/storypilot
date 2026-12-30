import { existsSync } from "node:fs";
import path from "node:path";
import type { MusicTrack, SfxKind } from "@packages/db/scripts/style-enums";

/** Built-in background music files in assets/audio. */
export const MUSIC_FILE = {
  orchestra: "dramatic-orchestra.ogg",
  tense: "tense-bed.ogg",
} as const satisfies Record<Exclude<MusicTrack, "none">, string>;

/** Built-in sound effect files in assets/audio. */
export const SFX_FILE = {
  door: "sfx-door.ogg",
  footsteps: "sfx-footsteps.ogg",
  shock: "sfx-shock.ogg",
  whoosh: "sfx-whoosh.ogg",
} as const satisfies Record<Exclude<SfxKind, "none">, string>;

/**
 * The desktop app, in development and installed, keeps the audio beside its main bundle.
 * Running this package from its source reads them from assets/audio.
 */
export const audioDirOf = (moduleDir: string): string => {
  const beside = path.join(moduleDir, "audio");
  if (existsSync(beside)) {
    return beside;
  }
  const source = path.resolve(moduleDir, "../assets/audio");
  return existsSync(source) ? source : beside;
};

/** The file of one built-in music track, or undefined for "none". */
export const musicPath = (
  track: MusicTrack,
  audioDir = audioDirOf(import.meta.dirname),
): string | undefined => {
  if (track === "none") {
    return undefined;
  }
  const file = path.join(audioDir, MUSIC_FILE[track]);
  if (!existsSync(file)) {
    throw new Error(`The music file ${MUSIC_FILE[track]} is missing: ${file}`);
  }
  return file;
};

/** The file of one built-in sound effect, or undefined for "none". */
export const sfxPath = (
  sfx: SfxKind,
  audioDir = audioDirOf(import.meta.dirname),
): string | undefined => {
  if (sfx === "none") {
    return undefined;
  }
  const file = path.join(audioDir, SFX_FILE[sfx]);
  if (!existsSync(file)) {
    throw new Error(`The sound effect ${SFX_FILE[sfx]} is missing: ${file}`);
  }
  return file;
};

/** Fails when a folder lacks any built-in audio file that the renderer needs. */
export const mustHaveAudio = (audioDir: string): void => {
  const all = [...Object.values(MUSIC_FILE), ...Object.values(SFX_FILE)];
  const missing = all.filter((name) => !existsSync(path.join(audioDir, name)));
  if (missing.length > 0) {
    throw new Error(`Missing audio files in ${audioDir}: ${missing.join(", ")}`);
  }
};
