import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { mustBeTake } from "../check-take";
import { findComputerProblem, listWarnings, readComputer, type Computer } from "../computer";
import type { EngineState, MakeOptions, TakeFile, TakeJob, VideoEngine } from "../engine";
import { runLogged } from "../run-logged";
import { waitUntilFree, type WaitTimes } from "../wait-until-free";
import { readWangpFolder, type WangpFolder } from "./wangp-folder";
import { createProgressReader, findFailure } from "./wangp-progress";
import { wangpSettings, writeConfig } from "./wangp-settings";

interface WangpOptions {
  /** The folder of WanGP. */
  folder: string;
  /** What starts it, for tests. */
  program?: readonly [string, ...string[]] | undefined;
  /** How the computer is, for tests. */
  read?: (() => Promise<Computer>) | undefined;
  readFolder?: ((folder: string) => Promise<WangpFolder>) | undefined;
  stallMs?: number | undefined;
  times?: WaitTimes | undefined;
}

const OUT_OF_MEMORY = /out of memory/i;

const ENVIRONMENT = {
  // Nothing of a job may go to the internet, or wait for it.
  HF_HUB_OFFLINE: "1",
  PYTHONIOENCODING: "utf-8",
  // Without this the status lines come only at the end.
  PYTHONUNBUFFERED: "1",
};

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** WanGP names the file after the time and the prompt. */
const findVideo = async (folder: string): Promise<string | undefined> => {
  const names = await readdir(folder).catch(() => []);
  const name = names.find((candidate) => candidate.endsWith(".mp4"));
  return name === undefined ? undefined : path.join(folder, name);
};

const failureText = (said: string | undefined, code: number | null): string => {
  if (said !== undefined && OUT_OF_MEMORY.test(said)) {
    return "The graphics card ran out of memory. Close other programs and try again";
  }
  return said === undefined
    ? `The engine ended without a video (exit code ${String(code)}). Its log says more`
    : `The engine could not make this video: ${said}`;
};

/** Runs WanGP as a program of its own for each video, so that a crash or a stop leaves nothing. */
export const createWangpEngine = ({
  folder,
  program,
  read = () => readComputer(folder),
  readFolder = readWangpFolder,
  stallMs,
  times,
}: WangpOptions): VideoEngine => {
  const check = async (): Promise<EngineState> => {
    const computer = await read();
    const problem =
      findComputerProblem(computer) ??
      (await readFolder(folder).then(
        () => undefined,
        (error: unknown) => messageOf(error),
      ));
    return problem === undefined
      ? { computer, state: "ready", warnings: listWarnings(computer) }
      : { computer, problem, state: "broken" };
  };

  const make = async (
    job: TakeJob,
    { folder: workFolder, log, onProgress, signal }: MakeOptions,
  ): Promise<TakeFile> => {
    const { python } = await readFolder(folder);
    await waitUntilFree(
      read,
      (reason) => {
        onProgress({ reason, step: "waiting" });
      },
      signal,
      times,
    );
    onProgress({ share: 0, step: "loading" });

    const configFolder = path.join(workFolder, "config");
    const outputFolder = path.join(workFolder, "output");
    const settingsFile = path.join(workFolder, "settings.json");
    await writeConfig(folder, configFolder);
    await mkdir(outputFolder, { recursive: true });
    await writeFile(settingsFile, JSON.stringify(wangpSettings(job), null, 2));

    const [file, ...first] = program ?? [python, "wgp.py"];
    const readProgress = createProgressReader();
    let said: string | undefined;
    const code = await runLogged(
      {
        args: [
          ...first,
          ...["--process", settingsFile, "--output-dir", outputFolder],
          ...["--config", configFolder, "--offline"],
        ],
        cwd: folder,
        env: { ...process.env, ...ENVIRONMENT },
        file,
      },
      {
        log,
        onLine: (line) => {
          said = findFailure(line) ?? said;
          const progress = readProgress(line);
          if (progress) {
            onProgress(progress);
          }
        },
        signal,
        stallMs,
      },
    );

    // The exit code is no proof: WanGP can skip a job and still end well.
    const video = await findVideo(outputFolder);
    if (code !== 0 || video === undefined) {
      throw new Error(failureText(said, code));
    }
    await mustBeTake(video, job.frames, signal);
    return { file: video, frames: job.frames };
  };

  return { check, make };
};
