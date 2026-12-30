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
