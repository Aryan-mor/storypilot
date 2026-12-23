import { spawn } from "node:child_process";
import { buffer, text } from "node:stream/consumers";

interface FfmpegOptions {
  cwd?: string;
  input?: Uint8Array;
}

/** Runs the ffmpeg found on the PATH and returns what it writes to its output. */
export const runFfmpeg = async (
  args: readonly string[],
  { cwd, input }: FfmpegOptions = {},
): Promise<Buffer> => {
  const child = spawn("ffmpeg", ["-hide_banner", "-v", "error", "-y", ...args], {
    cwd,
    windowsHide: true,
  });
  const exit = new Promise<null | number>((resolve, reject) => {
    child.on("error", (cause) => {
      reject(new Error("ffmpeg could not start. Is it installed?", { cause }));
    });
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
  if (code !== 0) {
    throw new Error(`ffmpeg failed: ${problems.trim()}`);
  }
  return output;
};
