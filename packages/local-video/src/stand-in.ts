import { copyFile, mkdtemp, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { runFfmpeg } from "@packages/render/ffmpeg";
import type { Computer } from "./computer";
import type { EngineState, MakeOptions, TakeFile, TakeJob, VideoEngine } from "./engine";
import { TAKE_FPS, TAKE_HEIGHT, TAKE_WIDTH, takeSeconds } from "./take-format";

/** A computer that can make videos and has nothing else to do. */
export const FREE_COMPUTER: Computer = {
  card: {
    driver: "610.91",
    freeMemoryMb: 6000,
    load: 0.05,
    memoryMb: 8188,
    name: "NVIDIA GeForce RTX 4070",
    temperature: 50,
  },
  freeDiskGb: 80,
  freeMemoryGb: 40,
  memoryGb: 64,
};

const SIZE = `${String(TAKE_WIDTH)}x${String(TAKE_HEIGHT)}`;

/** A plain picture with a tone, in the size and the length of a real video. */
export const tinyVideoArgs = (frames: number, file: string, size = SIZE): string[] => [
  ...["-f", "lavfi", "-i", `color=c=teal:s=${size}:r=${String(TAKE_FPS)}`],
  ...["-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000"],
  ...["-frames:v", String(frames), "-t", String(takeSeconds(frames))],
  ...["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", file],
];

export interface StandInEngine extends VideoEngine {
  /** Every video that was asked for, in order. */
  jobs: readonly TakeJob[];
  /** The next video fails with this text. */
  failNext: (problem: string) => void;
}

/** An engine for tests of what uses it. Each video is there at once, and no graphics card is used. */
export const createStandInEngine = (
  state: EngineState = { computer: FREE_COMPUTER, state: "ready", warnings: [] },
): StandInEngine => {
  const jobs: TakeJob[] = [];
  const failures: string[] = [];
  let shared: Promise<string> | undefined;

  const tinyVideo = async (frames: number): Promise<string> => {
    shared ??= mkdtemp(path.join(tmpdir(), "storypilot-stand-in-"));
    const file = path.join(await shared, `${String(frames)}.mp4`);
    if (!(await stat(file).catch(() => undefined))) {
      await runFfmpeg(tinyVideoArgs(frames, file));
    }
    return file;
  };

  const make = async (
    job: TakeJob,
    { folder, log, onProgress, signal }: MakeOptions,
  ): Promise<TakeFile> => {
    jobs.push(job);
    onProgress({ share: 0.5, step: "moving" });
    await writeFile(log, `Stand-in: seed ${String(job.seed)}\n`);
    const problem = failures.shift();
    if (problem !== undefined) {
      throw new Error(problem);
    }
    const file = path.join(folder, "take.mp4");
    await copyFile(await tinyVideo(job.frames), file);
    signal.throwIfAborted();
    return { file, frames: job.frames };
  };

  return {
    check: () => Promise.resolve(state),
    failNext: (problem) => {
      failures.push(problem);
    },
    jobs,
    make,
  };
};
