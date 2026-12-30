import type { Clip } from "./clip";
import { runFfmpeg } from "./ffmpeg";
import { SAMPLE_RATE } from "./format";

/** Extracts a video clip's audio track as a mono `Clip` at `SAMPLE_RATE`. */
export const extractAudioClip = async (
  file: string,
  text: string,
  style: string,
  signal?: AbortSignal,
): Promise<Clip> => {
  const raw = await runFfmpeg(
    ["-i", file, "-vn", "-ac", "1", "-ar", String(SAMPLE_RATE), "-f", "f32le", "pipe:1"],
    { signal },
  );
  const length = Math.floor(raw.byteLength / 4);
  const samples = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    samples[index] = raw.readFloatLE(index * 4);
  }
  return { samples, spans: [], style, text };
};
