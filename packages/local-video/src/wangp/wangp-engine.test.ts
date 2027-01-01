import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { TakeJob, TakeProgress } from "../engine";
import { FREE_COMPUTER, tinyVideoArgs } from "../stand-in";
import { createWangpEngine } from "./wangp-engine";

const FRAMES = 49;
const TIMES = { lookAgainMs: 1, waitMs: 5 };
// The script writes real videos, and CI has no FFmpeg.
const withFfmpeg = it.skipIf(spawnSync("ffmpeg", ["-version"]).status !== 0);

/** Prints what WanGP prints, and takes what to do from its first argument. */
const SCRIPT = `
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const [mode, note, ...args] = process.argv.slice(2);
const valueOf = (name) => args[args.indexOf(name) + 1];
const settings = JSON.parse(fs.readFileSync(valueOf("--process"), "utf8"));
const output = path.join(valueOf("--output-dir"), "2026-12-30_seed" + settings.seed + "_Medium shot.mp4");
fs.writeFileSync(note, JSON.stringify({
  args, folder: process.cwd(), offline: process.env.HF_HUB_OFFLINE, settings,
  config: fs.existsSync(path.join(valueOf("--config"), "wgp_config.json"))
    ? JSON.parse(fs.readFileSync(path.join(valueOf("--config"), "wgp_config.json"), "utf8"))
    : null,
}));
const say = (text) => process.stdout.write(text);
const video = (tiny) => spawnSync("ffmpeg", ["-v", "error", "-y", ...JSON.parse(tiny), output]);
const steps = () => {
  say("\\r  [22/44] Loading - Hooks and LoRA Slots Transformer Model");
  say("\\r  [24/48] Encoding Text Prompt | 3.2s / 5.7s");
  say("\\r  [4/8] Denoising First Phase | 29.7s / 50.7s");
  say("\\r  [8/8] VAE Decoding | 39.2s / 39.2s");
  say("\\r  [1/3] Denoising Second Phase | 52.6s / 1m 16s");
  say("\\r  [8/16] VAE Decoding | 1m 18s / 1m 18s");
  say("\\r  [0/1] Saving File 2026-12-30.mp4\\n");
};
if (mode === "ok") {
  steps();
  video(process.env.TINY_VIDEO);
  say("\\n  Task 1 completed\\nQueue completed: 1/1 tasks in 1m 26s\\n");
} else if (mode === "small") {
  video(process.env.SMALL_VIDEO);
} else if (mode === "skip") {
  say("  [SKIP] Task 1 failed validation: The start image is missing\\nQueue completed: 0/1 tasks in 0s (1 skipped)\\n");
} else if (mode === "memory") {
  say("\\n  [ERROR] CUDA out of memory. Tried to allocate 2.00 GiB\\n");
  process.exit(1);
} else if (mode === "nothing") {
  say("Queue completed: 1/1 tasks in 0s\\n");
} else if (mode === "damaged") {
  fs.writeFileSync(output, "not a video");
} else if (mode === "hang") {
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "inherit" });
  fs.writeFileSync(note, JSON.stringify({ child: child.pid }));
  setInterval(() => {}, 1000);
}
`;

let root: string;
let script: string;
let wangp: string;

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "storypilot-wangp-test-"));
  script = path.join(root, "wangp.cjs");
  wangp = path.join(root, "Wan2GP");
  await mkdir(wangp);
  await writeFile(script, SCRIPT);
  await writeFile(
    path.join(wangp, "wgp_config.json"),
    '{ "checkpoints_paths": ["ckpts"], "video_container": "mkv" }',
  );
  vi.stubEnv("TINY_VIDEO", JSON.stringify(tinyVideoArgs(FRAMES, "").slice(0, -1)));
  vi.stubEnv("SMALL_VIDEO", JSON.stringify(tinyVideoArgs(FRAMES, "", "352x640").slice(0, -1)));
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(root, { force: true, maxRetries: 10, recursive: true });
});

const JOB: TakeJob = {
  frames: FRAMES,
  picture: "D:/pictures/one.jpg",
  prompt: "Medium shot of a woman at a window.\n\nShe blinks once.",
  seed: 271828,
};

const noteSchema = z.record(z.string(), z.unknown());

/** Runs one job against the script and returns everything that can be looked at afterwards. */
const start = async (mode: string, job = JOB, stallMs?: number) => {
  const folder = await mkdtemp(path.join(root, "job-"));
  const note = path.join(folder, "note.json");
  const log = path.join(folder, "job.log");
  const progress: TakeProgress[] = [];
  const controller = new AbortController();
  const engine = createWangpEngine({
    folder: wangp,
    program: [process.execPath, script, mode, note],
    read: () => Promise.resolve(FREE_COMPUTER),
    readFolder: () => Promise.resolve({ python: "python" }),
    stallMs,
    times: TIMES,
  });
  const work = path.join(folder, "work");
  await mkdir(work);
  const made = engine.make(job, {
    folder: work,
    log,
    onProgress: (one) => progress.push(one),
    signal: controller.signal,
  });
  return {
    log: () => readFile(log, "utf8"),
    made,
    note: async () => noteSchema.parse(JSON.parse(await readFile(note, "utf8"))),
    progress,
    stop: () => {
      controller.abort();
    },
    work,
  };
};

const isRunning = (pid: number): boolean => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

describe("the WanGP engine", () => {
  withFfmpeg(
    "makes a video in its own folder, offline and with its own configuration",
    async () => {
      const { log, made, note, progress, work } = await start("ok");
      const { file, frames } = await made;
      expect(frames).toBe(FRAMES);
      expect(path.dirname(file)).toBe(path.join(work, "output"));

      const seen = await note();
      expect(seen.folder).toBe(wangp);
      expect(seen.offline).toBe("1");
      expect(seen.args).toContain("--offline");
      expect(seen.settings).toEqual(
        Object.fromEntries<number | string>([
          ["model_type", "ltx2_25_22B_distilled"],
          ["prompt", "Medium shot of a woman at a window. She blinks once."],
          ["image_prompt_type", "S"],
          ["image_start", JOB.picture],
          ["resolution", "704x1280"],
          ["video_length", FRAMES],
          ["seed", JOB.seed],
        ]),
      );
      expect(seen.config).toHaveProperty("checkpoints_paths", ["ckpts"]);
      expect(seen.config).toHaveProperty("video_container", "mp4");
      const own = await readFile(path.join(wangp, "wgp_config.json"), "utf8");
      expect(own).toContain("mkv");

      expect(progress.map(({ step }) => step)).toEqual([
        "loading",
        "loading",
        "loading",
        "moving",
        "refining",
        "saving",
        "saving",
      ]);
      const shares = progress.map((one) => (one.step === "waiting" ? 0 : one.share));
      expect(shares).toEqual([...shares].sort((left, right) => left - right));
      expect(await log()).toContain("Queue completed: 1/1 tasks");
    },
  );

  withFfmpeg(
    "lets a recording drive the lips, with the settings of the approved test",
    async () => {
      const { made, note } = await start("ok", { ...JOB, audio: "D:/voice/line.wav" });
      await made;
      const { settings } = await note();
      expect(settings).toHaveProperty("audio_guide", "D:/voice/line.wav");
      expect(settings).toHaveProperty("audio_prompt_type", "AS");
      expect(settings).toHaveProperty("audio_scale", 1);
    },
  );

  withFfmpeg("locks the end frame with SE when endPicture is set", async () => {
    const { made, note } = await start("ok", { ...JOB, endPicture: JOB.picture });
    await made;
    const { settings } = await note();
    expect(settings).toHaveProperty("image_prompt_type", "SE");
    expect(settings).toHaveProperty("image_end", JOB.picture);
  });

  it.each([
    ["skip", "The start image is missing"],
    ["memory", "ran out of memory"],
    ["nothing", "ended without a video (exit code 0)"],
    ["damaged", "not a video"],
  ])("does not take the result of a job that went wrong: %s", async (mode, problem) => {
    const { made } = await start(mode);
    await expect(made).rejects.toThrow(problem);
  });

  withFfmpeg("does not take a video of another size", async () => {
    const { made } = await start("small");
    await expect(made).rejects.toThrow("352x640 instead of 704x1280");
  });

  withFfmpeg("does not take a video of another length", async () => {
    const { made } = await start("ok", { ...JOB, frames: 97 });
    await expect(made).rejects.toThrow("49 frames instead of 97");
  });

  it("ends everything that it started when the user stops", async () => {
    const { made, note, stop } = await start("hang");
    const { child } = await vi.waitFor(note, { timeout: 10_000 });
    stop();
    await expect(made).rejects.toThrow("stopped");
    await vi.waitFor(() => {
      expect(isRunning(Number(child))).toBe(false);
    });
  }, 20_000);

  it("ends an engine that no longer says anything", async () => {
    const { made, note } = await start("hang", JOB, 1500);
    await expect(made).rejects.toThrow("said nothing for too long");
    expect(isRunning(Number((await note()).child))).toBe(false);
  }, 20_000);

  it("leaves nothing in the folder of WanGP", async () => {
    expect(await readdir(wangp)).toEqual(["wgp_config.json"]);
  });
});

describe("the check of the engine", () => {
  const check = (computer = FREE_COMPUTER, problem?: string) =>
    createWangpEngine({
      folder: wangp,
      read: () => Promise.resolve(computer),
      readFolder: () =>
        problem === undefined
          ? Promise.resolve({ python: "python" })
          : Promise.reject(new Error(problem)),
    }).check();

  it("is ready on a tested computer", async () => {
    expect(await check()).toEqual({ computer: FREE_COMPUTER, state: "ready", warnings: [] });
  });

  it("says what is missing", async () => {
    const noCard = await check({ ...FREE_COMPUTER, card: undefined });
    expect(noCard.state === "broken" && noCard.problem).toContain("No NVIDIA graphics card");
    expect(await check(FREE_COMPUTER, "It is gone")).toMatchObject({
      problem: "It is gone",
      state: "broken",
    });
  });
});
