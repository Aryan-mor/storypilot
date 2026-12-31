import { cropFilters } from "./camera";
import { runFfmpeg } from "./ffmpeg";
import type { Crop, Framing } from "./reel";

interface Still {
  crop?: Crop | undefined;
  framing: Framing;
  height: number;
  /** The file of the whole picture. */
  picture: string;
  width: number;
}

/** Saves what a shot shows of its picture, filling the size that is asked for. */
export const saveStill = async (
  { crop, framing, height, picture, width }: Still,
  file: string,
  signal?: AbortSignal,
): Promise<void> => {
  const size = `${String(width)}:${String(height)}`;
  const filter = [
    ...cropFilters(framing, crop),
    `scale=${size}:force_original_aspect_ratio=increase:flags=lanczos`,
    `crop=${size}`,
    "setsar=1",
  ].join(",");
  await runFfmpeg(["-i", picture, "-vf", filter, "-frames:v", "1", file], { signal });
};

/** Extracts the exact last frame of a video clip so a chained continuation starts seamlessly. */
export const saveLastFrame = async (
  video: string,
  frames: number,
  file: string,
  size?: { height: number; width: number },
  signal?: AbortSignal,
): Promise<void> => {
  const index = Math.max(0, frames - 1);
  const scale = size
    ? [
        `scale=${String(size.width)}:${String(size.height)}:force_original_aspect_ratio=increase:flags=lanczos`,
        `crop=${String(size.width)}:${String(size.height)}`,
        "setsar=1",
      ]
    : [];
  const filter = [`select=eq(n\\,${String(index)})`, ...scale].join(",");
  await runFfmpeg(
    ["-y", "-i", video, "-vf", filter, "-fps_mode", "passthrough", "-frames:v", "1", file],
    { signal },
  );
};
