import { floatsFromBytes } from "./clip";
import { runFfmpeg } from "./ffmpeg";
import { HEIGHT, SAMPLE_RATE, WIDTH } from "./format";
import { countFrames, probeClip } from "./probe";
import { findSpeech, type Span } from "./speech";

const SHORTEST_SECONDS = 0.5;

export interface ClipCut {
  /** Left out, the end of the clip. */
  endSeconds?: number | undefined;
  file: string;
  fps: number;
  /** Where the trimmed picture is saved. */
  output: string;
  signal?: AbortSignal | undefined;
  startSeconds: number;
}

export interface PreparedClip {
  frames: number;
  /** Mono, exactly as long as the frames. Silence when the clip has no sound. */
  samples: Float32Array;
  /** Where something is heard, to place the subtitles. */
  spans: readonly Span[];
}

const fitLength = (samples: Float32Array, length: number): Float32Array => {
  const fitted = new Float32Array(length);
  fitted.set(samples.subarray(0, length));
  return fitted;
};

/** Trims a clip with its own sound and gives its picture the size and frame rate of the video. */
export const prepareClip = async ({
  endSeconds,
  file,
  fps,
  output,
  signal,
  startSeconds,
}: ClipCut): Promise<PreparedClip> => {
  const { hasAudio, seconds } = await probeClip(file, signal);
  const length = Math.min(endSeconds ?? seconds, seconds) - startSeconds;
  if (length < SHORTEST_SECONDS) {
    throw new Error("A clip is trimmed to less than half a second, or past its end");
  }
  const input = ["-ss", String(startSeconds), "-t", String(length), "-i", file];
  const size = `${String(WIDTH)}:${String(HEIGHT)}`;
  const filter = [
    `fps=${String(fps)}`,
    `scale=${size}:force_original_aspect_ratio=increase:flags=lanczos`,
    `crop=${size}`,
    "setsar=1",
    "format=yuv420p",
  ].join(",");
  const encoding = ["-c:v", "libx264", "-crf", "12", "-preset", "veryfast"];
  await runFfmpeg([...input, "-an", "-vf", filter, ...encoding, output], { signal });
  const frames = await countFrames(output, signal);

  // The pad keeps the sound in place when it starts later than the picture.
  const sound = ["-vn", "-af", "aresample=async=1:first_pts=0", "-ac", "1"];
  const format = ["-ar", String(SAMPLE_RATE), "-f", "f32le", "pipe:1"];
  const decoded = hasAudio
    ? floatsFromBytes(await runFfmpeg([...input, ...sound, ...format], { signal }))
    : new Float32Array(0);
  const samples = fitLength(decoded, Math.round((frames / fps) * SAMPLE_RATE));
  const heard = findSpeech(samples);
  const spans = heard.length > 0 ? heard : [{ end: samples.length, start: 0 }];
  return { frames, samples, spans };
};
