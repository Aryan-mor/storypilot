import { takeSeconds } from "@packages/local-video/take-format";
import { runFfmpeg } from "@packages/render/ffmpeg";

export interface TakeFrame {
  bytes: Uint8Array;
  label: string;
  mediaType: "image/jpeg";
  seconds: number;
}

const FRAME_POSITIONS = [
  { at: 0.05, label: "start" },
  { at: 0.5, label: "middle" },
  { at: 0.92, label: "end" },
] as const;

/** Extracts start, middle, and end frames of a take as JPEGs for visual inspection. */
export const readTakeFrames = async (
  file: string,
  frames: number,
  signal?: AbortSignal,
): Promise<TakeFrame[]> => {
  const duration = takeSeconds(frames);
  const results: TakeFrame[] = [];
  for (const { at, label } of FRAME_POSITIONS) {
    const seconds = Math.max(0, Math.min(duration - 0.05, duration * at));
    const bytes = await runFfmpeg(
      [
        "-ss",
        seconds.toFixed(2),
        "-i",
        file,
        "-frames:v",
        "1",
        "-vf",
        "scale=352:-1",
        "-q:v",
        "5",
        "-f",
        "image2pipe",
        "-vcodec",
        "mjpeg",
        "pipe:1",
      ],
      { signal },
    );
    results.push({ bytes: new Uint8Array(bytes), label, mediaType: "image/jpeg", seconds });
  }
  return results;
};
