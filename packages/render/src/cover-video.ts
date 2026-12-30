import { mkdir } from "node:fs/promises";
import path from "node:path";
import { runFfmpeg } from "./ffmpeg";
import { FPS, HEIGHT, SAMPLE_RATE, WIDTH } from "./format";

export interface PrependCoverOptions {
  /** How long the cover itself is shown, before the video's own first frame. */
  seconds?: number;
  signal?: AbortSignal;
}

const VIDEO = ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", String(FPS)];
const QUALITY = ["-crf", "18", "-preset", "medium", "-movflags", "+faststart"];
const AUDIO = ["-c:a", "aac", "-b:a", "192k", "-ar", String(SAMPLE_RATE)];
const DEFAULT_SECONDS = 0.2;

/**
 * Postiz may refuse a cover sent on its own. The fallback: a copy of the video with the cover
 * shown as a very short first frame, with silence under it to keep the audio in sync. Never
 * touches the saved video; writes a new file at `output` instead.
 */
export const prependCoverFrame = async (
  video: string,
  cover: string,
  output: string,
  { seconds = DEFAULT_SECONDS, signal }: PrependCoverOptions = {},
): Promise<void> => {
  await mkdir(path.dirname(path.resolve(output)), { recursive: true });
  const coverVideo = `[1:v]scale=${String(WIDTH)}:${String(HEIGHT)},fps=${String(FPS)},format=yuv420p[coverv]`;
  const joined = "[coverv][2:a][0:v][0:a]concat=n=2:v=1:a=1[outv][outa]";
  await runFfmpeg(
    [
      "-i",
      path.resolve(video),
      "-loop",
      "1",
      "-t",
      String(seconds),
      "-i",
      path.resolve(cover),
      "-f",
      "lavfi",
      "-t",
      String(seconds),
      "-i",
      `anullsrc=channel_layout=stereo:sample_rate=${String(SAMPLE_RATE)}`,
      "-filter_complex",
      `${coverVideo};${joined}`,
      "-map",
      "[outv]",
      "-map",
      "[outa]",
      ...VIDEO,
      ...QUALITY,
      ...AUDIO,
      path.resolve(output),
    ],
    { signal },
  );
};
