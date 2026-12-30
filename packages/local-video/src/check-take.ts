import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { runFfmpeg } from "@packages/render/ffmpeg";
import { TAKE_HEIGHT, TAKE_WIDTH, takeSeconds } from "./take-format";

const run = promisify(execFile);

const streamSchema = z.object({
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the name of ffprobe
  codec_type: z.string(),
  duration: z.coerce.number().optional(),
  height: z.number().optional(),
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the name of ffprobe
  nb_read_packets: z.coerce.number().optional(),
  width: z.number().optional(),
});
const probeSchema = z.object({ streams: z.array(streamSchema) });

const PROBE = [
  ...["-v", "error", "-count_packets", "-of", "json"],
  ...["-show_entries", "stream=codec_type,width,height,duration,nb_read_packets"],
];
/** Sound comes in blocks, so it can end a little before the picture. */
const SOUND_SLACK_SECONDS = 0.25;

const readStreams = async (file: string, signal: AbortSignal) => {
  const { stdout } = await run("ffprobe", [...PROBE, file], { signal, windowsHide: true });
  return probeSchema.parse(JSON.parse(stdout)).streams;
};

/** Plays the whole file without showing it. Damage is only found on the way. */
const findDamage = async (file: string, signal: AbortSignal): Promise<boolean> => {
  try {
    await runFfmpeg(["-xerror", "-i", file, "-f", "null", "-"], { signal });
    return false;
  } catch (error) {
    signal.throwIfAborted();
    return error instanceof Error;
  }
};

/** Throws unless the file is a whole video with the size, the length and the sound asked for. */
export const mustBeTake = async (
  file: string,
  frames: number,
  signal: AbortSignal,
): Promise<void> => {
  const streams = await readStreams(file, signal).catch(() => {
    signal.throwIfAborted();
    return [];
  });
  const picture = streams.find(({ codec_type: type }) => type === "video");
  const sound = streams.find(({ codec_type: type }) => type === "audio");
  if (!picture) {
    throw new Error("The engine made a file that is not a video. Try again");
  }
  const { height = 0, nb_read_packets: made = 0, width = 0 } = picture;
  if (width !== TAKE_WIDTH || height !== TAKE_HEIGHT) {
    throw new Error(
      `The engine made a video of ${String(width)}x${String(height)} instead of ${String(TAKE_WIDTH)}x${String(TAKE_HEIGHT)}`,
    );
  }
  if (made !== frames) {
    throw new Error(
      `The engine made ${String(made)} frames instead of ${String(frames)}. Try again`,
    );
  }
  if (!sound || (sound.duration ?? 0) < takeSeconds(frames) - SOUND_SLACK_SECONDS) {
    throw new Error("The engine made a video without its whole sound. Try again");
  }
  if (await findDamage(file, signal)) {
    throw new Error("The engine made a damaged video. Try again");
  }
};
