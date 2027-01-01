import { execFile } from "node:child_process";
import { promisify } from "node:util";

const runProcess = promisify(execFile);

export interface ClipInfo {
  hasAudio: boolean;
  /** Length of the picture. */
  seconds: number;
}

/** Reads what ffprobe says about a video file. Throws when it holds no picture that moves. */
export const probeClip = async (file: string, signal?: AbortSignal): Promise<ClipInfo> => {
  const entries = "stream=codec_type,duration:format=duration";
  const { stdout } = await runProcess(
    "ffprobe",
    ["-v", "error", "-show_entries", entries, "-of", "json", file],
    { signal, windowsHide: true },
  );
  const { format, streams = [] } = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: Partial<Record<string, string>>[];
  };
  const picture = streams.find((stream) => stream.codec_type === "video");
  const seconds = Number(picture?.duration ?? format?.duration);
  if (!picture || !Number.isFinite(seconds) || seconds <= 0) {
    throw new Error("This file is not a video");
  }
  return { hasAudio: streams.some((stream) => stream.codec_type === "audio"), seconds };
};

export const countFrames = async (file: string, signal?: AbortSignal): Promise<number> => {
  const entries = ["-select_streams", "v:0", "-count_packets", "-show_entries"];
  const { stdout } = await runProcess(
    "ffprobe",
    ["-v", "error", ...entries, "stream=nb_read_packets", "-of", "csv=p=0", file],
    { signal, windowsHide: true },
  );
  return Number.parseInt(stdout, 10);
};
