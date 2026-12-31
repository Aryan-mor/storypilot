import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDatabase } from "@packages/db/database";
import type { Language } from "@packages/db/episodes/languages";
import { setEpisodeVisuals } from "@packages/db/episodes/query";
import { approveEpisodeRecording, saveEpisodeRecording } from "@packages/db/recordings/query";
import { recordingIdSchema, recordingNameSchema } from "@packages/db/recordings/recording-file";
import { saveScriptVersion } from "@packages/db/scripts/version-query";
import { saveSpeech } from "@packages/db/stories/speech-query";
import { chooseCharacterVoice, chooseNarratorVoice } from "@packages/db/voices/query";
import { createStandInEngine, type StandInEngine } from "@packages/local-video/stand-in";
import { framesFor } from "@packages/local-video/take-format";
import { runFfmpeg } from "@packages/render/ffmpeg";
import { SAMPLE_RATE } from "@packages/render/format";
import { approveEpisodeVersion } from "../scripts/write-script";
import { listVoiceParts } from "../voice/voice-parts";
import { takeFilePath } from "./take-files";
import { readTakeFrames } from "./take-frames";
import { createTakeMaker, type TakeJob, type TakeMaker } from "./take-maker";
import { approveShotTake, deleteShotTake, listTakes, missingTakes } from "./takes";
import { createTestEpisode, testShot, type TestEpisode } from "./test-episode";

let env: TestEpisode;
let root: string;
let pictures: string;
let recordings: string;
let takesFolder: string;
let logs: string;
let engine: StandInEngine;
let maker: TakeMaker;
let changes: TakeJob[];
let lineSeconds: Record<string, number>;

const makePng = async (file: string): Promise<void> => {
  await mkdir(path.dirname(file), { recursive: true });
  await runFfmpeg(["-f", "lavfi", "-i", "color=c=navy:s=704x1280", "-frames:v", "1", file]);
};

const drawRealPictures = async (): Promise<void> => {
  env.draw();
  for (const shot of listTakes(env.db, env.episode.id)) {
    if (shot.picture) {
      await makePng(path.join(pictures, shot.picture));
    }
  }
};

const recordAll = async (language: Language): Promise<void> => {
  chooseNarratorVoice(env.db, language, "voice-narrator");
  chooseCharacterVoice(env.db, env.ida.id, language, "voice-ida");
  chooseCharacterVoice(env.db, env.tom.id, language, "voice-tom");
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

const addPersian = (text: string): void => {
  const [shot] = env.shots();
  if (!shot) {
    throw new Error("No shot");
  }
  saveScriptVersion(env.db, env.episode.id, "fa", {
    hook: "حالا",
    lines: shot.lines.map((_line, index) => ({
      position: index,
      shotId: shot.id,
      style: "low",
      text,
    })),
    options: [],
    question: "",
    teaser: "",
  });
  approveEpisodeVersion(env.db, env.episode.id, "fa");
};

const waitIdle = async (): Promise<void> => {
  await vi.waitFor(
    () => {
      expect(maker.state().state).not.toBe("making");
    },
    { interval: 20, timeout: 15_000 },
  );
};

beforeEach(async () => {
  env = createTestEpisode();
  setEpisodeVisuals(env.db, env.episode.id, "video");
  root = await mkdtemp(path.join(tmpdir(), "storypilot-take-maker-"));
  pictures = path.join(root, "pictures");
  recordings = path.join(root, "recordings");
  takesFolder = path.join(root, "takes");
  logs = path.join(root, "logs");
  await Promise.all([
    mkdir(pictures, { recursive: true }),
    mkdir(recordings, { recursive: true }),
    mkdir(takesFolder, { recursive: true }),
    mkdir(logs, { recursive: true }),
  ]);
  engine = createStandInEngine();
  changes = [];
  lineSeconds = {};
  maker = createTakeMaker({
    cut: (_audio, lines) =>
      Promise.resolve(
        lines.map((text) => {
          const seconds = lineSeconds[text] ?? 2;
          return {
            samples: new Float32Array(Math.round(seconds * SAMPLE_RATE)),
            spans: [],
            style: "low",
            text,
          };
        }),
      ),
    db: env.db,
    engine: () => ({ engine, takesFolder }),
    folders: { logs, pictures, recordings },
    onChange: (job) => {
      changes.push(job);
    },
  });
});

afterEach(async () => {
  maker.stop();
  closeDatabase(env.db);
  await rm(root, { force: true, maxRetries: 5, recursive: true });
});

describe("take maker", () => {
  it("makes a shared shot for the longest spoken language without an audio guide", async () => {
    env.save(testShot("Wide shot of bakery", [env.ida], null));
    env.approveScript();
    await drawRealPictures();
    addPersian("یک خط طولانی فارسی");
    saveSpeech(env.db, env.story.id, { language: "en", mode: "model", spokenIn: "en" });
    saveSpeech(env.db, env.story.id, { language: "fa", mode: "recording", spokenIn: "fa" });
    lineSeconds["Line 1 of the narrator."] = 2;
    lineSeconds["یک خط طولانی فارسی"] = 4.5;
    await recordAll("en");
    await recordAll("fa");

    const [shot] = env.shots();
    if (!shot) {
      throw new Error("Expected shot");
    }
    expect(missingTakes(env.db, env.episode.id, "en")).toHaveLength(1);
    expect(missingTakes(env.db, env.episode.id, "fa")).toHaveLength(1);

    const started = maker.make({ episodeId: env.episode.id, shotId: shot.id });
    expect(started).toMatchObject({ ok: true });
    await waitIdle();
    expect(maker.state()).toEqual({ state: "idle" });

    const [job] = engine.jobs;
    expect(job?.audio).toBeUndefined();
    expect(job?.frames).toBe(framesFor(4.5 + 0.5));
    expect(job?.prompt).toContain("Nobody speaks");

    const [state] = listTakes(env.db, env.episode.id);
    const take = state?.versions[0]?.takes[0];
    if (!take) {
      throw new Error("Expected take");
    }
    expect(take.isApproved).toBe(false);
    const savedFile = takeFilePath(takesFolder, take.id);
    expect(await stat(savedFile)).toBeDefined();
    const frames = await readTakeFrames(savedFile, take.frames);
    expect(frames.map(({ label }) => label)).toEqual(["start", "middle", "end"]);
    expect(frames.every(({ bytes }) => bytes.length > 0)).toBe(true);

    // Approving a shared shot satisfies both English and Persian.
    approveShotTake(env.db, env.episode.id, take.id);
    expect(missingTakes(env.db, env.episode.id, "en")).toEqual([]);
    expect(missingTakes(env.db, env.episode.id, "fa")).toEqual([]);
  }, 30_000);

  it("uses an audio guide for recording-mode speech and picks a new seed on retry", async () => {
    env.save(testShot("Close-up of Ida", [env.ida], env.ida));
    env.approveScript();
    await drawRealPictures();
    addPersian("سلام");
    saveSpeech(env.db, env.story.id, { language: "fa", mode: "recording", spokenIn: "fa" });
    await recordAll("fa");

    const [shot] = env.shots();
    if (!shot) {
      throw new Error("Expected shot");
    }
    const first = maker.make({ episodeId: env.episode.id, language: "fa", shotId: shot.id });
    expect(first).toMatchObject({ ok: true });
    await waitIdle();
    const second = maker.make({ episodeId: env.episode.id, language: "fa", shotId: shot.id });
    expect(second).toMatchObject({ ok: true });
    await waitIdle();

    expect(engine.jobs).toHaveLength(2);
    expect(engine.jobs[0]?.audio).toBeDefined();
    expect(engine.jobs[0]?.prompt).toContain('"سلام"');
    expect(engine.jobs[1]?.seed).not.toBe(engine.jobs[0]?.seed);

    const takes =
      listTakes(env.db, env.episode.id)[0]?.versions.find(({ language }) => language === "fa")
        ?.takes ?? [];
    const [firstTake, secondTake] = takes;
    if (!firstTake || !secondTake) {
      throw new Error("Expected two takes");
    }
    approveShotTake(env.db, env.episode.id, firstTake.id);
    approveShotTake(env.db, env.episode.id, secondTake.id);
    const updated = listTakes(env.db, env.episode.id)[0]?.versions.find(
      ({ language }) => language === "fa",
    )?.takes;
    expect(updated?.filter(({ isApproved }) => isApproved).map(({ id }) => id)).toEqual([
      secondTake.id,
    ]);

    await deleteShotTake(env.db, takesFolder, env.episode.id, firstTake.id);
    expect(await maker.find(firstTake.id)).toBeUndefined();
  }, 30_000);

  it("refuses shots that exceed the maximum local video length", async () => {
    env.save(testShot("Close-up of Ida", [env.ida], env.ida));
    env.approveScript();
    await drawRealPictures();
    saveSpeech(env.db, env.story.id, { language: "en", mode: "model", spokenIn: "en" });
    lineSeconds["Line 1 of Ida."] = 12;
    await recordAll("en");

    const [shot] = env.shots();
    if (!shot) {
      throw new Error("Expected shot");
    }
    expect(
      maker.make({ episodeId: env.episode.id, language: "en", shotId: shot.id }),
    ).toMatchObject({
      ok: true,
    });
    await waitIdle();
    const state = maker.state();
    expect(state.state === "failed" && state.problem).toContain("at most 10.0 seconds");
  });

  it("locks split clips of the same picture to SE and chains from the previous last frame", async () => {
    env.save(testShot("Wide shot of bakery", [env.ida], null), {
      ...testShot("Wide shot of bakery", [env.ida], null, null),
      reusePictureOf: 0,
    });
    env.approveScript();
    await drawRealPictures();
    saveSpeech(env.db, env.story.id, { language: "en", mode: "model", spokenIn: "en" });
    await recordAll("en");

    const [first, second] = env.shots();
    if (!first || !second) {
      throw new Error("Expected two shots");
    }

    // Second shot waits until the first shot's video is approved.
    expect(maker.make({ episodeId: env.episode.id, shotId: second.id })).toMatchObject({
      ok: false,
      problem: expect.stringContaining("Approve the video of") as string,
    });

    expect(maker.make({ episodeId: env.episode.id, shotId: first.id })).toMatchObject({
      ok: true,
    });
    await waitIdle();
    const firstJob = engine.jobs[0];
    expect(firstJob?.endPicture).toBe(firstJob?.picture);

    const firstTake = listTakes(env.db, env.episode.id)[0]?.versions[0]?.takes[0];
    if (!firstTake) {
      throw new Error("Expected first take");
    }
    approveShotTake(env.db, env.episode.id, firstTake.id);

    expect(maker.make({ episodeId: env.episode.id, shotId: second.id })).toMatchObject({
      ok: true,
    });
    await waitIdle();
    const secondJob = engine.jobs[1];
    expect(secondJob?.endPicture).toBe(secondJob?.picture);
    expect(secondJob?.picture).toMatch(/start\.png$/);
  }, 30_000);

  it("refuses to make a talking clip on a kissing or closed-mouth picture", async () => {
    env.save(testShot("Wide shot of couple kissing in the living room", [env.ida], env.ida));
    env.approveScript();
    await drawRealPictures();
    saveSpeech(env.db, env.story.id, { language: "en", mode: "model", spokenIn: "en" });
    await recordAll("en");

    const [shot] = env.shots();
    if (!shot) {
      throw new Error("Expected shot");
    }
    expect(
      maker.make({ episodeId: env.episode.id, language: "en", shotId: shot.id }),
    ).toMatchObject({
      ok: false,
      problem: expect.stringContaining("closed-mouth or kissing") as string,
    });
  });
});
