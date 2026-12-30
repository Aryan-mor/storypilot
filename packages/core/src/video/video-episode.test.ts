import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDatabase } from "@packages/db/database";
import type { Language } from "@packages/db/episodes/languages";
import { setEpisodeVisuals } from "@packages/db/episodes/query";
import { approveEpisodeRecording, saveEpisodeRecording } from "@packages/db/recordings/query";
import { recordingIdSchema, recordingNameSchema } from "@packages/db/recordings/recording-file";
import { setShotVideo } from "@packages/db/scripts/query";
import { saveScriptVersion } from "@packages/db/scripts/version-query";
import { saveSpeech } from "@packages/db/stories/speech-query";
import { insertTake } from "@packages/db/takes/query";
import { takeIdSchema } from "@packages/db/takes/take-id";
import { chooseCharacterVoice, chooseNarratorVoice } from "@packages/db/voices/query";
import type { Clip } from "@packages/render/clip";
import { runFfmpeg } from "@packages/render/ffmpeg";
import { SAMPLE_RATE } from "@packages/render/format";
import type { renderReel } from "@packages/render/render-reel";
import { approveEpisodeVersion } from "../scripts/write-script";
import { takeFilePath } from "../takes/take-files";
import { approveShotTake, listTakes } from "../takes/takes";
import { createTestEpisode, testShot, type TestEpisode } from "../takes/test-episode";
import { listVoiceParts } from "../voice/voice-parts";
import { collectReel } from "./collect-reel";
import { createVideoMaker } from "./video-maker";

let env: TestEpisode;
let root: string;
let takesFolder: string;
let videos: string;
let recordings: string;
let pictures: string;
const render = vi.fn<typeof renderReel>();

const recordAll = async (language: Language): Promise<void> => {
  chooseNarratorVoice(env.db, language, "voice-narrator");
  chooseCharacterVoice(env.db, env.ida.id, language, "voice-ida");
  for (const part of listVoiceParts(env.db, env.episode.id, language)) {
    const id = recordingIdSchema.parse(randomUUID());
    const name = recordingNameSchema.parse(`${randomUUID()}-0.wav`);
    await writeFile(path.join(recordings, name), Buffer.from([1, 2, 3]));
    saveEpisodeRecording(env.db, {
      episodeId: env.episode.id,
      files: [{ isUnclear: false, lineCount: part.lines.length, mediaType: "audio/wav", name }],
      id,
      key: part.key,
    });
    approveEpisodeRecording(env.db, env.episode.id, id);
  }
};

const addPersian = (): void => {
  const lines = env.shots().flatMap((shot) =>
    shot.lines.map((_line, index) => ({
      position: index,
      shotId: shot.id,
      style: "calm",
      text: "سلام",
    })),
  );
  saveScriptVersion(env.db, env.episode.id, "fa", {
    hook: "حالا",
    lines,
    options: [],
    question: "",
    teaser: "",
  });
  approveEpisodeVersion(env.db, env.episode.id, "fa");
};

const makeTinyTake = async (
  episodeId: TestEpisode["episode"]["id"],
  key: string,
  prompt: string,
  seed: number,
) => {
  const id = takeIdSchema.parse(randomUUID());
  const file = takeFilePath(takesFolder, id);
  await runFfmpeg([
    "-f",
    "lavfi",
    "-i",
    "color=c=navy:s=704x1280:r=24",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:sample_rate=48000",
    "-t",
    "2",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    file,
  ]);
  insertTake(env.db, { createdAt: new Date(), episodeId, frames: 49, id, key, prompt, seed });
  return id;
};

beforeEach(async () => {
  env = createTestEpisode();
  setEpisodeVisuals(env.db, env.episode.id, "video");
  root = await mkdtemp(path.join(tmpdir(), "storypilot-video-ep-"));
  takesFolder = path.join(root, "takes");
  videos = path.join(root, "videos");
  recordings = path.join(root, "recordings");
  pictures = path.join(root, "pictures");
  await runFfmpeg(["-version"]);
  await Promise.all([
    mkdir(takesFolder, { recursive: true }),
    mkdir(videos, { recursive: true }),
    mkdir(recordings, { recursive: true }),
    mkdir(pictures, { recursive: true }),
  ]);
  render.mockReset().mockImplementation(async (_reel, _voice, { output }) => {
    await writeFile(output, "video");
  });
});

afterEach(async () => {
  closeDatabase(env.db);
  await rm(root, { force: true, maxRetries: 5, recursive: true });
});

describe("video episode assembly", () => {
  it("blocks until takes are approved, mixes still + shared + model-voice shots at 24 fps, and shares approved takes across languages", async () => {
    env.save(
      testShot("Wide shot of bakery", [env.ida], null),
      testShot("Close-up of Ida", [env.ida], env.ida),
      testShot("Insert of letter", [], null),
    );
    env.approveScript();
    env.draw();
    const [, , insertShot] = env.shots();
    if (!insertShot) {
      throw new Error("Expected insert shot");
    }
    setShotVideo(env.db, insertShot.id, { usesPicture: true });
    addPersian();
    saveSpeech(env.db, env.story.id, { language: "en", mode: "model", spokenIn: "en" });
    saveSpeech(env.db, env.story.id, { language: "fa", mode: "recording", spokenIn: "fa" });
    await recordAll("en");
    await recordAll("fa");

    const blocked = collectReel(env.db, env.episode.id, pictures, "en", undefined, takesFolder);
    expect(blocked.ready).toBeNull();
    expect(blocked.missing.some((line) => line.includes("Approve the English shot videos"))).toBe(
      true,
    );

    const [sharedPlan, talkingPlan] = listTakes(env.db, env.episode.id);
    const sharedVersion = sharedPlan?.versions[0];
    const enVersion = talkingPlan?.versions.find(({ language }) => language === "en");
    const faVersion = talkingPlan?.versions.find(({ language }) => language === "fa");
    if (
      !sharedVersion?.key ||
      !sharedVersion.prompt ||
      !enVersion?.key ||
      !enVersion.prompt ||
      !faVersion?.key ||
      !faVersion.prompt
    ) {
      throw new Error("Expected take plans");
    }

    const sharedTake = await makeTinyTake(
      env.episode.id,
      sharedVersion.key,
      sharedVersion.prompt,
      1,
    );
    const enTake = await makeTinyTake(env.episode.id, enVersion.key, enVersion.prompt, 2);
    const faTake = await makeTinyTake(env.episode.id, faVersion.key, faVersion.prompt, 3);
    approveShotTake(env.db, env.episode.id, sharedTake);
    approveShotTake(env.db, env.episode.id, enTake);
    approveShotTake(env.db, env.episode.id, faTake);

    const enReel = collectReel(
      env.db,
      env.episode.id,
      pictures,
      "en",
      undefined,
      takesFolder,
    ).ready;
    const faReel = collectReel(
      env.db,
      env.episode.id,
      pictures,
      "fa",
      undefined,
      takesFolder,
    ).ready;
    expect(enReel?.reel.fps).toBe(24);
    expect(enReel?.reel.shots[0]).toMatchObject({ video: takeFilePath(takesFolder, sharedTake) });
    expect(enReel?.reel.shots[0]?.useVideoAudio).toBeUndefined();
    expect(enReel?.reel.shots[1]).toMatchObject({
      useVideoAudio: true,
      video: takeFilePath(takesFolder, enTake),
    });
    expect(enReel?.reel.shots[2]?.video).toBeUndefined();

    expect(faReel?.reel.shots[0]).toMatchObject({ video: takeFilePath(takesFolder, sharedTake) });
    expect(faReel?.reel.shots[1]).toMatchObject({ video: takeFilePath(takesFolder, faTake) });
    expect(faReel?.reel.shots[1]?.useVideoAudio).toBeUndefined();

    const maker = createVideoMaker({
      cut: (_audio, lines) =>
        Promise.resolve(
          lines.map((text): Clip => ({
            samples: new Float32Array(SAMPLE_RATE),
            spans: [],
            style: "calm",
            text,
          })),
        ),
      db: env.db,
      folders: { fonts: path.join(root, "fonts"), pictures, recordings, videos },
      onChange: () => undefined,
      render,
      takesFolder: () => takesFolder,
    });
    expect(maker.make(env.episode.id, "en")).toEqual({ ok: true });
    await vi.waitFor(
      async () => {
        expect((await maker.read(env.episode.id, "en")).job.state).not.toBe("making");
      },
      { interval: 25, timeout: 15_000 },
    );
    const [, voice] = render.mock.calls[0] ?? [];
    // Model-voice shot uses the 2s audio extracted from the video instead of the 1s TTS clip.
    expect(voice?.shots[1]?.[0]?.samples.length).toBeGreaterThan(SAMPLE_RATE * 1.8);
    expect((await maker.read(env.episode.id, "en")).video?.isCurrent).toBe(true);

    // Approving another take marks the assembled episode outdated.
    const enTake2 = await makeTinyTake(env.episode.id, enVersion.key, enVersion.prompt, 4);
    approveShotTake(env.db, env.episode.id, enTake2);
    expect((await maker.read(env.episode.id, "en")).video?.isCurrent).toBe(false);
  }, 60_000);
});
