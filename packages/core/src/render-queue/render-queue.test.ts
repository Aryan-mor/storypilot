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
import { saveSpeech } from "@packages/db/stories/speech-query";
import { chooseCharacterVoice, chooseNarratorVoice } from "@packages/db/voices/query";
import { createStandInEngine, type StandInEngine } from "@packages/local-video/stand-in";
import { runFfmpeg } from "@packages/render/ffmpeg";
import { SAMPLE_RATE } from "@packages/render/format";
import { createTakeMaker, type TakeMaker } from "../takes/take-maker";
import { listTakes } from "../takes/takes";
import { createTestEpisode, testShot, type TestEpisode } from "../takes/test-episode";
import { createVideoMaker, type VideoMaker } from "../video/video-maker";
import { listVoiceParts } from "../voice/voice-parts";
import { createRenderQueue, type AfterAction, type PowerControl } from "./render-queue";

let env: TestEpisode;
let root: string;
let pictures: string;
let recordings: string;
let takesFolder: string;
let logs: string;
let videos: string;
let engine: StandInEngine;
let takes: TakeMaker;
let video: VideoMaker;
let powerActions: AfterAction[];
let keepAwakeCalls: boolean[];
let blackScreenCalls: { idleMinutes: number | undefined; on: boolean }[];
let idleSeconds: number;
let sendingPost: boolean;
let temps: number[];

const makePower = (): PowerControl => ({
  getIdleSeconds: () => idleSeconds,
  keepAwake: (on) => {
    keepAwakeCalls.push(on);
  },
  runAfterAction: (action) => {
    powerActions.push(action);
    return Promise.resolve();
  },
  setBlackScreen: (on, idleMinutes) => {
    blackScreenCalls.push({ idleMinutes, on });
  },
});

const prepareEpisode = async (): Promise<void> => {
  env.save(testShot("Wide shot of bakery", [env.ida], null));
  env.approveScript();
  env.draw();
  const png = path.join(root, "tiny.png");
  await runFfmpeg(["-f", "lavfi", "-i", "color=c=teal:s=704x1280", "-frames:v", "1", png]);
  const { copyFile } = await import("node:fs/promises");
  for (const shot of listTakes(env.db, env.episode.id)) {
    if (shot.picture) {
      await copyFile(png, path.join(pictures, shot.picture));
    }
  }
  saveSpeech(env.db, env.story.id, { language: "en", mode: "model", spokenIn: "en" });
  const language: Language = "en";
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

beforeEach(async () => {
  env = createTestEpisode();
  setEpisodeVisuals(env.db, env.episode.id, "video");
  root = await mkdtemp(path.join(tmpdir(), "storypilot-queue-"));
  pictures = path.join(root, "pictures");
  recordings = path.join(root, "recordings");
  takesFolder = path.join(root, "takes");
  logs = path.join(root, "logs");
  videos = path.join(root, "videos");
  await Promise.all(
    [pictures, recordings, takesFolder, logs, videos].map((dir) => mkdir(dir, { recursive: true })),
  );
  engine = createStandInEngine();
  powerActions = [];
  keepAwakeCalls = [];
  blackScreenCalls = [];
  idleSeconds = 600;
  sendingPost = false;
  temps = [55];
  const cut = (_audio: Uint8Array, lines: readonly string[]) =>
    Promise.resolve(
      lines.map((text) => ({
        samples: new Float32Array(SAMPLE_RATE * 2),
        spans: [],
        style: "calm",
        text,
      })),
    );
  takes = createTakeMaker({
    cut,
    db: env.db,
    engine: () => ({ engine, takesFolder }),
    folders: { logs, pictures, recordings },
    onChange: () => undefined,
  });
  video = createVideoMaker({
    cut,
    db: env.db,
    folders: { fonts: root, pictures, recordings, videos },
    onChange: () => undefined,
    render: async (_reel, _voice, { output }) => {
      await writeFile(output, "video");
    },
    takesFolder: () => takesFolder,
  });
});

afterEach(async () => {
  takes.stop();
  video.stop();
  closeDatabase(env.db);
  await rm(root, { force: true, maxRetries: 5, recursive: true });
});

describe("render queue", () => {
  it("keeps screensOffEnabled off by default, auto-approves passing takes, assembles video, and runs afterAction once", async () => {
    await prepareEpisode();
    const queue = createRenderQueue({
      countdownSeconds: 0,
      db: env.db,
      isSendingPost: () => sendingPost,
      pollMs: 10,
      power: makePower(),
      qualityCheck: () => Promise.resolve({ ok: true }),
      readTempC: () => Promise.resolve(temps.shift() ?? 55),
      takes,
      video,
    });
    expect(queue.status().options.screensOffEnabled).toBe(false);
    expect(queue.status().options.afterAction).toBe("nothing");

    queue.add({ episodeId: env.episode.id, languages: ["en"] });
    expect(queue.start({ afterAction: "hibernate", autoApprove: true })).toEqual({ ok: true });
    await vi.waitFor(
      () => {
        expect(queue.status().state).toBe("idle");
      },
      { interval: 20, timeout: 15_000 },
    );

    const summary = queue.summary();
    expect(summary?.autoApprovedShots).toBe(1);
    expect(summary?.episodes[0]?.finished).toEqual(["en"]);
    expect(summary?.afterActionTaken).toBe("hibernate");
    expect(powerActions).toEqual(["hibernate"]);
    expect(keepAwakeCalls).toEqual([true, false]);
    expect(blackScreenCalls).toEqual([
      { idleMinutes: 3, on: false },
      { idleMinutes: 3, on: false },
    ]);
  }, 30_000);

  it("enables the black screen overlay only when screensOffEnabled is on and closes it when done", async () => {
    await prepareEpisode();
    const queue = createRenderQueue({
      countdownSeconds: 0,
      db: env.db,
      isSendingPost: () => false,
      pollMs: 10,
      power: makePower(),
      qualityCheck: () => Promise.resolve({ ok: true }),
      readTempC: () => Promise.resolve(55),
      takes,
      video,
    });
    queue.add({ episodeId: env.episode.id, languages: ["en"] });
    queue.start({ autoApprove: true, screensOffEnabled: true });
    await vi.waitFor(
      () => {
        expect(queue.status().state).toBe("idle");
      },
      { interval: 20, timeout: 15_000 },
    );
    expect(blackScreenCalls).toEqual([
      { idleMinutes: 3, on: true },
      { idleMinutes: 3, on: false },
    ]);
  }, 30_000);

  it("closes the black screen overlay when stopped or toggled off during a run", async () => {
    await prepareEpisode();
    const queue = createRenderQueue({
      countdownSeconds: 0,
      db: env.db,
      isSendingPost: () => false,
      pollMs: 10,
      power: makePower(),
      qualityCheck: () => Promise.resolve({ ok: true }),
      readTempC: () => Promise.resolve(55),
      takes,
      video,
    });
    queue.add({ episodeId: env.episode.id, languages: ["en"] });
    queue.start({ screensOffEnabled: true });
    queue.setOptions({ screensOffEnabled: false });
    queue.stop();
    await vi.waitFor(
      () => {
        expect(queue.status().state).toBe("idle");
      },
      { interval: 20, timeout: 15_000 },
    );
    expect(blackScreenCalls[0]).toEqual({ idleMinutes: 3, on: true });
    expect(blackScreenCalls.at(-1)).toEqual({ idleMinutes: 3, on: false });
    expect(blackScreenCalls.slice(1).every(({ on }) => !on)).toBe(true);
  });

  it("pauses to cool when GPU reaches coolStartTempC and resumes at coolResumeTempC", async () => {
    await prepareEpisode();
    temps = [85, 78, 69];
    const queue = createRenderQueue({
      countdownSeconds: 0,
      db: env.db,
      isSendingPost: () => false,
      pollMs: 5,
      power: makePower(),
      qualityCheck: () => Promise.resolve({ ok: true }),
      readTempC: () => Promise.resolve(temps.shift() ?? 60),
      takes,
      video,
    });
    queue.add({ episodeId: env.episode.id, languages: ["en"] });
    queue.start({ autoApprove: true });
    await vi.waitFor(
      () => {
        expect(queue.status().state).toBe("idle");
      },
      { interval: 20, timeout: 15_000 },
    );
    const summary = queue.summary();
    expect(summary?.coolingPauses).toBe(1);
    expect(summary?.maxTempC).toBe(85);
  }, 30_000);

  it("polls GPU temperature during a render and cools before the next clip if it spiked", async () => {
    await prepareEpisode();
    // Clip 1 starts cool (60 C), spikes to 88 C mid-render, drops to 76 C before clip 2, then cools to 69 C.
    const readings: number[] = [];
    let attempt = 0;
    let clock = 0;
    let beforeNextChecks = 0;
    const queue = createRenderQueue({
      countdownSeconds: 0,
      db: env.db,
      isSendingPost: () => false,
      now: () => clock,
      pollMs: 5000,
      power: makePower(),
      qualityCheck: () => {
        attempt += 1;
        return Promise.resolve(attempt === 1 ? { ok: false, reason: "retry" } : { ok: true });
      },
      readTempC: () => {
        let val: number;
        if (attempt === 0 && takes.state().state !== "making") {
          val = 60;
        } else if (takes.state().state === "making") {
          val = attempt === 0 ? 88 : 65;
        } else {
          const coolTemps = [76, 74, 69];
          val = coolTemps[beforeNextChecks] ?? 69;
          beforeNextChecks += 1;
        }
        readings.push(val);
        return Promise.resolve(val);
      },
      sleep: (ms) => {
        clock += ms === 50 ? 5000 : ms;
        return new Promise((resolve) => {
          setTimeout(resolve, 1);
        });
      },
      takes,
      video,
    });
    queue.add({ episodeId: env.episode.id, languages: ["en"] });
    queue.setOptions({ coolResumeTempC: 70, coolStartTempC: 85 });
    queue.start({ autoApprove: true });
    await vi.waitFor(
      () => {
        expect(queue.status().state).toBe("idle");
      },
      { interval: 20, timeout: 15_000 },
    );
    const summary = queue.summary();
    expect(summary?.maxTempC).toBe(88);
    expect(summary?.coolingPauses).toBe(1);
    expect(summary?.autoApprovedShots).toBe(1);
    expect(beforeNextChecks).toBeGreaterThanOrEqual(3);
  }, 30_000);

  it("retries failed quality checks and skips after-queue action on recent input", async () => {
    await prepareEpisode();
    idleSeconds = 30;
    let calls = 0;
    const queue = createRenderQueue({
      countdownSeconds: 0,
      db: env.db,
      isSendingPost: () => false,
      pollMs: 5,
      power: makePower(),
      qualityCheck: () => {
        calls += 1;
        return Promise.resolve(calls === 1 ? { ok: false, reason: "bad lips" } : { ok: true });
      },
      readTempC: () => Promise.resolve(55),
      takes,
      video,
    });
    queue.add({ episodeId: env.episode.id, languages: ["en"] });
    queue.start({ afterAction: "shutdown", autoApprove: true });
    await vi.waitFor(
      () => {
        expect(queue.status().state).toBe("idle");
      },
      { interval: 20, timeout: 15_000 },
    );
    expect(calls).toBe(2);
    expect(queue.summary()?.afterActionTaken).toBe("skipped_input");
    expect(powerActions).toEqual([]);
  }, 30_000);

  it("supports add, move, remove, and never runs after-queue action after Stop", async () => {
    await prepareEpisode();
    const queue = createRenderQueue({
      countdownSeconds: 5,
      db: env.db,
      isSendingPost: () => false,
      pollMs: 10,
      power: makePower(),
      qualityCheck: () => Promise.resolve({ ok: true }),
      readTempC: () => Promise.resolve(55),
      takes,
      video,
    });
    const first = queue.add({ episodeId: env.episode.id, languages: ["en"] });
    const second = queue.add({ episodeId: env.episode.id, languages: ["fa"] });
    expect(queue.move(second.id, 0).map(({ id }) => id)).toEqual([second.id, first.id]);
    expect(queue.remove(second.id).map(({ id }) => id)).toEqual([first.id]);
    queue.setAfter("hibernate");
    expect(queue.status().options.afterAction).toBe("hibernate");
    queue.start();
    queue.stop();
    await vi.waitFor(
      () => {
        expect(queue.status().state).toBe("idle");
      },
      { interval: 20, timeout: 15_000 },
    );
    expect(powerActions).toEqual([]);
    expect(queue.summary()?.afterActionTaken).toBe("skipped_stopped");
  });
});
