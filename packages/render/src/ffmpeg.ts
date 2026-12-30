import { spawn } from "node:child_process";
import { buffer, text } from "node:stream/consumers";

interface FfmpegOptions {
  cwd?: string;
  input?: Uint8Array;
  /** `info` keeps filter summaries such as loudness on stderr. */
  log?: "error" | "info";
  /** Ends the process. */
  signal?: AbortSignal | undefined;
}

interface FfmpegResult {
  log: string;
  output: Buffer;
}

const run = async (
  args: readonly string[],
  { cwd, input, log = "error", signal }: FfmpegOptions = {},
): Promise<FfmpegResult> => {
  signal?.throwIfAborted();
  const child = spawn("ffmpeg", ["-hide_banner", "-v", log, "-y", ...args], {
    cwd,
    signal,
    windowsHide: true,
  });
  const failures: Error[] = [];
  child.on("error", (cause) => {
    failures.push(cause);
  });
  // `close` also follows a stop or a failed start, and only then no process holds a file.
  const exit = new Promise<null | number>((resolve) => {
    child.on("close", resolve);
  });
  // ffmpeg may stop reading before the end of its input; its exit code tells whether it failed.
  child.stdin.on("error", () => undefined);
  child.stdin.end(input);

  const [code, output, problems] = await Promise.all([
    exit,
    buffer(child.stdout),
    text(child.stderr),
  ]);
  signal?.throwIfAborted();
  if (failures.length > 0) {
    throw new Error("ffmpeg could not start. Is it installed?", { cause: failures[0] });
  }
  if (code !== 0) {
    throw new Error(`ffmpeg failed: ${problems.trim()}`);
  }
  return { log: problems, output };
};

/** Runs the ffmpeg found on the PATH and returns what it writes to its output. */
export const runFfmpeg = async (
  args: readonly string[],
  options: FfmpegOptions = {},
): Promise<Buffer> => (await run(args, options)).output;

/** Runs ffmpeg and returns stderr, where measurement filters write their summary. */
export const readFfmpegLog = async (
  args: readonly string[],
  options: FfmpegOptions = {},
): Promise<string> => (await run(args, { ...options, log: "info" })).log;
